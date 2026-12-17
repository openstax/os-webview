/* global global, expect, afterEach, afterAll */
import {server, installFetch, unmatched} from './helpers/msw-server';

// Suites that cannot move yet. Remove a line when its suite is fixed.
// Fake timers stall MSW's async responses:
//   left-content, use-school-suggestion-list, renewal-form, partner-context
// These read the page as soon as the first request resolves. The old mocker answered every
// request in the same microtask turn, and MSW answers each one on its own turn:
//   blog/blog.test, k12/resources, partners/partners.test
// These pass, but cover less code under MSW because their data arrives on a different turn:
//   general/general.test, blog/blog-unified.test, blog/explore-page.test, subjects/webinars.test
const legacyOnly = [
    'details/left-content.test',
    'models/use-school-suggestion-list.test',
    'pages/renewal-form.test',
    'partners/partner-context.test',
    'blog/blog.test',
    'k12/resources.test',
    'partners/partners.test',
    'general/general.test',
    'blog/blog-unified.test',
    'blog/explore-page.test',
    'subjects/webinars.test'
];
const useMsw = !legacyOnly.some((name) => expect.getState().testPath.includes(name));

if (useMsw) {
    // Runs before each test file's own code, so a file that assigns global.fetch still wins.
    // MSW 1 patches an existing global fetch with Request, which jsdom 16 lacks, so fetch is
    // removed while the server starts. whatwg-fetch uses XHR, which MSW intercepts.
    delete global.fetch;
    server.listen({onUnhandledRequest: 'error'});
    installFetch();

    afterEach(() => {
        server.resetHandlers();
        const missed = unmatched.splice(0);

        if (missed.length > 0) {
            throw new Error(`Unhandled requests:\n${missed.join('\n')}`);
        }
    });

    afterAll(() => server.close());
}
