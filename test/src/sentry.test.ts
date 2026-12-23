import * as Sentry from '@sentry/react';
import {CmsUnreachableError} from '~/helpers/cms-errors';
import '~/sentry';

jest.mock('@sentry/react', () => ({
    init: jest.fn(),
    extraErrorDataIntegration: jest.fn()
}));
jest.mock('~/helpers/device', () => ({
    __esModule: true,
    default: () => true
}));
jest.mock('~/components/jsx-helpers/activate-scripts', () => ({
    isEmbedScriptUrl: (url: string) => url === 'blob:https://dev.openstax.org/cms-1'
}));

type Frame = {filename?: string};
type SentryEvent = {
    exception?: {values: {stacktrace?: {frames: Frame[]}}[]};
    tags?: Record<string, unknown>;
    level?: string;
    fingerprint?: string[];
};

const options = (Sentry.init as jest.Mock).mock.calls[0][0];
const beforeSend: (event: SentryEvent, hint?: {originalException?: unknown}) => SentryEvent | null = options.beforeSend;
const page = 'https://dev.openstax.org/details/books/biology-2e';
const ourBundle = 'https://dev.openstax.org/dist/main-abc.min.js';
const vendor = 'https://cdn.example.com/dist/lib.js';
const extension = 'chrome-extension://abc/content.js';
const cmsEmbed = 'blob:https://dev.openstax.org/cms-1';
const sentryWrapper = 'https://dev.openstax.org/dist/npm.sentry-abc.min.js';

function eventWithFrames(...filenames: (string | undefined)[]): SentryEvent {
    return {
        exception: {
            values: [{stacktrace: {frames: filenames.map((filename) => ({filename}))}}]
        }
    };
}

function sentOrDropped(event: SentryEvent) {
    return beforeSend(event) === null ? 'dropped' : 'sent';
}

describe('sentry', () => {
    it('is disabled off production', () => {
        expect(window.location.hostname).toBe('dev.openstax.org');
        expect(options.enabled).toBe(false);
    });
    it('keeps errors with a frame in our bundles', () => {
        expect(sentOrDropped(eventWithFrames(vendor, ourBundle))).toBe('sent');
    });
    it('drops errors made only of other origins', () => {
        expect(sentOrDropped(eventWithFrames(extension, vendor, '<anonymous>'))).toBe('dropped');
    });
    it('does not count the frame Sentry adds when it wraps a third-party callback', () => {
        expect(sentOrDropped(eventWithFrames(vendor, sentryWrapper))).toBe('dropped');
        expect(sentOrDropped(eventWithFrames(ourBundle, sentryWrapper))).toBe('sent');
        expect(sentOrDropped(eventWithFrames(page, sentryWrapper))).toBe('sent');
    });
    it('keeps inline scripts, which GTM tags and CMS embeds run as', () => {
        expect(sentOrDropped(eventWithFrames(page, vendor))).toBe('sent');
        expect(sentOrDropped(eventWithFrames('<anonymous>'))).toBe('sent');
    });
    it('keeps and tags errors from CMS embed scripts', () => {
        const event = eventWithFrames(cmsEmbed, vendor);

        expect(sentOrDropped(event)).toBe('sent');
        expect(event.tags).toHaveProperty('cms_embed', true);
    });
    it('recognises CMS embed frames whose blob: prefix the stack parser dropped', () => {
        const event = eventWithFrames('https://dev.openstax.org/cms-1');

        expect(sentOrDropped(event)).toBe('sent');
        expect(event.tags).toHaveProperty('cms_embed', true);
    });
    it('treats blob scripts that are not CMS embeds as other origins', () => {
        expect(sentOrDropped(eventWithFrames('blob:https://dev.openstax.org/other'))).toBe('dropped');
    });
    it('keeps errors with no stack to judge by', () => {
        expect(sentOrDropped({exception: {values: [{}]}})).toBe('sent');
        expect(sentOrDropped({})).toBe('sent');
        expect(sentOrDropped(eventWithFrames(undefined))).toBe('sent');
    });
    it('keeps the first CMS failure per endpoint and drops the next', () => {
        const hint = {originalException: new CmsUnreachableError('sentry-test/one', 'x')};
        const first = eventWithFrames(ourBundle);

        expect(beforeSend(first, hint)).toBe(first);
        expect(first).toMatchObject({
            level: 'warning',
            fingerprint: ['CmsUnreachableError', 'sentry-test'],
            tags: {'cms_endpoint': 'sentry-test'}
        });
        expect(beforeSend(eventWithFrames(ourBundle), hint)).toBeNull();
    });
    it('does not use up a CMS endpoint on a failure that another filter drops', () => {
        const hint = {originalException: new CmsUnreachableError('sentry-dropped/one', 'x')};

        window.history.pushState({}, '', '/l/some-link');
        expect(beforeSend(eventWithFrames(ourBundle), hint)).toBeNull();
        window.history.pushState({}, '', '/details/books/biology-2e');
        expect(beforeSend(eventWithFrames(ourBundle), hint)).not.toBeNull();
    });
    describe('on Chrome or the Google app for iOS', () => {
        beforeEach(() => {
            jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
                'Mozilla/5.0 (iPad; CPU OS 26_6 like Mac OS X) CriOS/151.0.7922 Mobile/15E148'
            );
        });
        afterEach(() => jest.restoreAllMocks());

        it('drops inline-only stacks, since the browser injects its own', () => {
            expect(sentOrDropped(eventWithFrames(page, page))).toBe('dropped');
        });
        it('still keeps errors from our bundles, CMS embeds, or with no script frames', () => {
            expect(sentOrDropped(eventWithFrames(page, ourBundle))).toBe('sent');
            expect(sentOrDropped(eventWithFrames(page, cmsEmbed))).toBe('sent');
            expect(sentOrDropped(eventWithFrames(page, 'https://dev.openstax.org/cms-1'))).toBe('sent');
            expect(sentOrDropped(eventWithFrames('<anonymous>'))).toBe('sent');
        });
    });
});
