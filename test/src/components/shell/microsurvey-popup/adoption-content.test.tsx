import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import {useNavigate} from 'react-router-dom';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import useAdoptionMicrosurveyContent from '~/layouts/default/microsurvey-popup/adoption-content';
import * as UUC from '~/contexts/user';
import * as PC from '~/contexts/personalization';
import * as PostHog from '~/helpers/posthog';
import * as SF from '~/models/sfapi';
import userStatus from '~/../../test/src/data/userStatus';

const BASE_YEAR = 2026;
const DAY = 24 * 60 * 60 * 1000;
const uuid = 'test-uuid';
const STORAGE_KEY = `renewal_popup_snoozed_until:${uuid}`;

const mockBooks = jest.fn();

jest.mock('~/models/books', () => ({
    get fetchAllBooks() {
        return mockBooks();
    }
}));

/* eslint-disable camelcase */
const cmsBooks = [
    {
        book_state: 'live',
        title: 'Biology 2e',
        salesforce_name: 'Biology',
        salesforce_abbreviation: 'Biology',
        cover_url: 'https://example.com/biology.svg',
        subjects: ['Science']
    }
];
/* eslint-enable camelcase */

function mockVisitor({
    segments = ['role:instructor', 'adopter:renewal_due'],
    email = 'someone@example.com',
    accountUuid = uuid
} = {}) {
    jest.spyOn(UUC, 'default').mockReturnValue({
        uuid: accountUuid,
        userStatus: {...userStatus, firstName: 'Roy', email, uuid: accountUuid}
    } as unknown as ReturnType<typeof UUC.default>);
    jest.spyOn(PC, 'default').mockReturnValue({
        status: 'ready',
        has: (s: string) => segments.includes(s)
    } as unknown as ReturnType<typeof PC.default>);
}

function renewalStatus(books: {name: string; students: number | null; languages?: string[]}[]) {
    return {eligible: true, base_year: BASE_YEAR, books}; // eslint-disable-line camelcase
}

const onDone = jest.fn();

function Component() {
    const [ready, AdoptionContent] = useAdoptionMicrosurveyContent();

    return ready ? <AdoptionContent onDone={onDone} /> : <div>no popup</div>;
}

function show(path = '/details/books/biology-2e') {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <Component />
        </MemoryRouter>
    );
}

// Like the queue, keeps the popup it was first given
function QueuedPopup() {
    const [ready, Content] = useAdoptionMicrosurveyContent();
    const queued = React.useRef<typeof Content>();
    const navigate = useNavigate();

    if (ready && !queued.current) {
        queued.current = Content;
    }
    return (
        <React.Fragment>
            <button onClick={() => navigate('/renewal-form')}>go</button>
            {queued.current && <queued.current onDone={onDone} />}
        </React.Fragment>
    );
}

function showQueued() {
    const ui = () => (
        <MemoryRouter initialEntries={['/']}>
            <QueuedPopup />
        </MemoryRouter>
    );
    const {rerender} = render(ui());

    return () => rerender(ui());
}

async function settle() {
    await new Promise((resolve) => {
        setTimeout(resolve, 20);
    });
}

async function send() {
    // jsdom fires the empty iframe's own load event late; it must not pass for the response
    await settle();
    fireEvent.submit(document.querySelector('form') as HTMLFormElement);
    await screen.findByRole('button', {name: 'Sending...'});
    return document.querySelector('iframe') as HTMLIFrameElement;
}

function snoozedUntil() {
    return Number(localStorage.getItem(STORAGE_KEY));
}

function fieldValue(name: string) {
    return document.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value;
}

describe('microsurvey-popup/adoption-content', () => {
    const user = userEvent.setup();
    let sfApiFetch: jest.SpyInstance;

    beforeEach(() => {
        localStorage.setItem(STORAGE_KEY, '0');
        onDone.mockClear();
        mockBooks.mockReturnValue(Promise.resolve(cmsBooks));
        (window as unknown as {SETTINGS: object}).SETTINGS = {
            renewalEndpoint: 'https://example.com/renewal'
        };
        sfApiFetch = jest
            .spyOn(SF, 'default')
            .mockResolvedValue(renewalStatus([{name: 'Biology', students: 120}]));
    });

    it('stays away, and fetches nothing, when no renewal is due', async () => {
        mockVisitor({segments: ['role:instructor', 'adopter:current']});
        show();
        await settle();
        screen.getByText('no popup');
        expect(sfApiFetch).not.toHaveBeenCalled();
    });
    it('stays away while snoozed', async () => {
        localStorage.setItem(STORAGE_KEY, (Date.now() + DAY).toString());
        mockVisitor();
        show();
        await settle();
        screen.getByText('no popup');
    });
    it('stays away from the renewal form and snoozes', async () => {
        mockVisitor();
        show('/renewal-form');
        await settle();
        screen.getByText('no popup');
        expect(snoozedUntil()).toBeGreaterThan(Date.now() + 20 * DAY);
    });
    it('names the book and posts the known count for this year', async () => {
        mockVisitor();
        show();
        await screen.findByText(/Still teaching with Biology 2e this year/);
        expect(screen.getByRole<HTMLInputElement>('spinbutton').value).toBe('120');

        const form = document.querySelector('form') as HTMLFormElement;
        const frame = document.querySelector('iframe') as HTMLIFrameElement;

        expect(form.action).toBe('https://example.com/renewal');
        expect(form.target).toBe(frame.name);
        expect(fieldValue('accounts_uuid')).toBe(uuid);
        expect(fieldValue('application_source')).toBe('popup');
        expect(fieldValue('tracking_parameters')).toBe(
            `${window.location.origin}/details/books/biology-2e?from=popup-one-tap`
        );
        expect(form.closest('[data-analytics-nudge="adoption"]')?.getAttribute('data-nudge-placement'))
            .toBe('popup-one-tap');
        expect(JSON.parse(fieldValue('adoption_json') as string)).toEqual({
            Books: [
                {name: 'Biology', students: 120, language: 'English', baseYear: '2026'}
            ]
        });
    });
    it('posts nowhere in development, where the books are samples', async () => {
        const env = process.env as Record<string, string>;
        const saved = env.NODE_ENV;

        env.NODE_ENV = 'development';
        try {
            mockVisitor();
            show();
            await screen.findByText(/Still teaching with Biology 2e this year/);
            expect(document.querySelector('form')?.getAttribute('action')).toBe('about:blank');
        } finally {
            env.NODE_ENV = saved;
        }
    });
    it('thanks them once the submission lands, and stays quiet until July', async () => {
        mockVisitor();
        show();
        fireEvent.input(await screen.findByRole('spinbutton'), {target: {value: '90'}});
        await waitFor(() => expect(fieldValue('adoption_json')).toContain('"students":90'));
        const frame = document.querySelector('iframe') as HTMLIFrameElement;

        fireEvent.submit(document.querySelector('form') as HTMLFormElement);
        await screen.findByRole('button', {name: 'Sending...'});
        expect(document.querySelector('iframe')).toBe(frame);
        fireEvent.load(frame);
        await screen.findByText(/About 90 students/);

        const july = new Date(BASE_YEAR + 1, 6, 1).getTime();

        expect(snoozedUntil()).toBe(july);
        await user.click(screen.getByRole('button', {name: 'dismiss'}));
        expect(snoozedUntil()).toBe(july);
        expect(onDone).toHaveBeenCalled();
    });
    it.each([
        ['sfapi is down', null],
        ['sfapi returns an error', {code: 404, detail: 'No contact'}],
        ['they confirmed since the segments were stored', {eligible: false, books: []}]
    ])('stays away when %s', async (_, response) => {
        sfApiFetch.mockResolvedValue(response);
        mockVisitor();
        show();
        await settle();
        screen.getByText('no popup');
    });
    it('takes a blank count', async () => {
        mockVisitor();
        show();
        const input = await screen.findByRole<HTMLInputElement>('spinbutton');

        fireEvent.input(input, {target: {value: ''}});
        await waitFor(() => expect(fieldValue('adoption_json')).toContain('"students":null'));
        expect(input.checkValidity()).toBe(true);
        fireEvent.submit(document.querySelector('form') as HTMLFormElement);
        await screen.findByRole('button', {name: 'Sending...'});
        fireEvent.load(document.querySelector('iframe') as HTMLIFrameElement);
        await screen.findByText(/^Your students start class/);
    });
    it('lists several books, even one the CMS does not know', async () => {
        sfApiFetch.mockResolvedValue(renewalStatus([
            {name: 'Biology', students: 1200},
            {name: 'Mystery', students: null}
        ]));
        mockVisitor();
        show();
        await screen.findByText(/Still teaching with OpenStax this year/);
        screen.getByText('Mystery');
        screen.getByRole('button', {name: 'Yes, still using them'});
        screen.getAllByRole<HTMLInputElement>('spinbutton').forEach((input) =>
            expect(input.checkValidity()).toBe(true)
        );
    });
    it('snoozes when they go to the full form', async () => {
        mockVisitor();
        show();
        const link = await screen.findByRole('link', {name: 'Something changed'});

        link.addEventListener('click', (event) => event.preventDefault());
        await user.click(link);
        expect(snoozedUntil()).toBeGreaterThan(Date.now() + 20 * DAY);
    });
    it('still works when storage is blocked', async () => {
        const storagePrototype = Reflect.getPrototypeOf(localStorage) as Storage;
        const blocked = () => {
            throw new Error('blocked');
        };
        const getItem = jest.spyOn(storagePrototype, 'getItem')
            .mockImplementation(blocked);
        const setItem = jest.spyOn(storagePrototype, 'setItem')
            .mockImplementation(blocked);

        mockVisitor();
        show();
        await user.click(await screen.findByRole('button', {name: 'dismiss'}));
        expect(onDone).toHaveBeenCalled();
        getItem.mockRestore();
        setItem.mockRestore();
    });
    it('asks without covers when the CMS is down', async () => {
        mockBooks.mockReturnValue(Promise.reject(new Error('offline')));
        mockVisitor();
        show();
        await screen.findByText(/Still teaching with Biology this year/);
        expect(document.querySelector('img')).toBeNull();
    });
    it('closes when they reach the renewal form some other way', async () => {
        mockVisitor();
        showQueued();
        await screen.findByRole('spinbutton');
        expect(onDone).not.toHaveBeenCalled();
        await user.click(screen.getByRole('button', {name: 'go'}));
        await waitFor(() => expect(onDone).toHaveBeenCalled());
    });
    it.each([
        ['another instructor logs in', {accountUuid: 'other-uuid', email: 'other@example.com'}],
        ['the renewal is no longer due', {segments: ['role:instructor', 'adopter:confirmed']}],
        ['personalization fails', {segments: []}]
    ])('closes a waiting popup when %s', async (_, visitor) => {
        mockVisitor();
        const update = showQueued();

        await screen.findByRole('spinbutton');
        expect(onDone).not.toHaveBeenCalled();
        mockVisitor(visitor);
        update();
        await waitFor(() => expect(onDone).toHaveBeenCalled());
        expect(document.querySelector('.microsurvey-content')?.hasAttribute('hidden')).toBe(true);
    });
    it('keeps the thank-you up once the renewal is no longer due', async () => {
        mockVisitor();
        const update = showQueued();

        await screen.findByRole('spinbutton');
        fireEvent.load(await send());
        await screen.findByText(/About 120 students/);
        mockVisitor({segments: ['role:instructor', 'adopter:confirmed']});
        update();
        await settle();
        screen.getByText(/About 120 students/);
        expect(onDone).not.toHaveBeenCalled();
    });
    it('finishes sending before it goes away', async () => {
        mockVisitor();
        show();
        await screen.findByRole('spinbutton');
        const frame = await send();

        expect(screen.queryByRole('button', {name: 'Not this year'})).toBeNull();
        expect(screen.queryByRole('link', {name: 'Something changed'})).toBeNull();
        await user.click(screen.getByRole('button', {name: 'dismiss'}));
        await settle();
        expect(document.querySelector('.microsurvey-content')?.hasAttribute('hidden')).toBe(true);
        expect(document.querySelector('iframe')).toBe(frame);
        expect(onDone).not.toHaveBeenCalled();
        fireEvent.load(frame);
        await waitFor(() => expect(onDone).toHaveBeenCalled());
        expect(snoozedUntil()).toBe(new Date(BASE_YEAR + 1, 6, 1).getTime());
    });
    it('tells PostHog once, when the submission finishes', async () => {
        const captureEvent = jest.spyOn(PostHog, 'captureEvent').mockImplementation(() => undefined);

        mockVisitor();
        show();
        await screen.findByRole('spinbutton');
        const frame = await send();

        expect(captureEvent).not.toHaveBeenCalled();
        fireEvent.load(frame);
        await screen.findByText(/About 120 students/);
        expect(captureEvent.mock.calls).toEqual([
            ['renewal_submitted', {book_count: 1}] // eslint-disable-line camelcase
        ]);
        captureEvent.mockRestore();
    });
    it('thanks them for the count they sent, not a later edit', async () => {
        mockVisitor();
        show();
        const input = await screen.findByRole<HTMLInputElement>('spinbutton');
        const frame = await send();

        expect(input.readOnly).toBe(true);
        fireEvent.input(input, {target: {value: '90'}});
        fireEvent.load(frame);
        await screen.findByText(/About 120 students/);
    });
    it('does not apply one account\'s snooze to another', async () => {
        localStorage.setItem(STORAGE_KEY, (Date.now() + DAY).toString());
        mockVisitor({accountUuid: 'other-uuid'});
        show();
        await screen.findByRole('spinbutton');
    });
    it('drops the answer from sfapi when the page is gone', async () => {
        let respond: (value: unknown) => void = () => undefined;

        sfApiFetch.mockReturnValue(new Promise((resolve) => {
            respond = resolve;
        }));
        mockVisitor();
        const {unmount} = show();

        unmount();
        respond(renewalStatus([{name: 'Biology', students: 120}]));
        await settle();
        expect(document.querySelector('form')).toBeNull();
    });
    it('snoozes for a few weeks when closed', async () => {
        mockVisitor();
        show();
        await user.click(await screen.findByRole('button', {name: 'dismiss'}));
        expect(snoozedUntil()).toBeLessThan(Date.now() + 22 * DAY);
        expect(snoozedUntil()).toBeGreaterThan(Date.now() + 20 * DAY);
        expect(onDone).toHaveBeenCalled();
    });
    it('snoozes for the school year on "Not this year"', async () => {
        mockVisitor();
        show();
        await user.click(await screen.findByRole('button', {name: 'Not this year'}));
        expect(snoozedUntil()).toBe(new Date(BASE_YEAR + 1, 6, 1).getTime());
        expect(onDone).toHaveBeenCalled();
    });
    it('sends them to the form when there are too many books', async () => {
        sfApiFetch.mockResolvedValue(
            renewalStatus(['A', 'B', 'C', 'D'].map((name) => ({name, students: 1})))
        );
        mockVisitor();
        show();
        const link = await screen.findByRole('link', {name: 'Yes, update my books'});

        expect(link.getAttribute('href')).toContain('/renewal-form?from=popup&year=2026');
        expect(document.querySelector('form')).toBeNull();
    });
    it.each([
        [['Spanish']],
        [['English', 'Spanish']]
    ])('sends them to the form when a book was used in %p', async (languages) => {
        sfApiFetch.mockResolvedValue(renewalStatus([
            {name: 'Biology', students: 120, languages: ['English']},
            {name: 'Calculus Volume 1', students: 30, languages}
        ]));
        mockVisitor();
        show();
        await screen.findByRole('link', {name: 'Yes, update my books'});
        expect(document.querySelector('form')).toBeNull();
    });
    it.each([[['English']], [[]]])('takes the answer when the languages are %p', async (languages) => {
        sfApiFetch.mockResolvedValue(renewalStatus([{name: 'Biology', students: 120, languages}]));
        mockVisitor();
        show();
        await screen.findByRole('button', {name: 'Yes, still using it'});
    });
    it('sends them to the form when there is no email to report under', async () => {
        mockVisitor({email: ''});
        show();
        await screen.findByRole('link', {name: 'Yes, update my books'});
    });
});
