import {routes} from './fetch-routes';

const overrides = [];
const unmatched = [];

const matches = (match, url) => (typeof match === 'string' ? url.includes(match) : match.test(url));

const respond = (payload) => ({
    ok: true,
    json: () => Promise.resolve(payload),
    text: () => Promise.resolve(payload)
});

/**
 * Answers requests matching `match` (a substring or a RegExp) with `payload` for the rest of
 * the current test. The newest override wins, ahead of every route in fetch-routes.js.
 */
export function mockRoute(match, payload) {
    overrides.unshift({match, payload});
}

export function resetRoutes() {
    overrides.length = 0;
}

/** Returns the URLs that matched no route since the last call, and forgets them. */
export function takeUnmatched() {
    return unmatched.splice(0);
}

// eslint-disable-next-line no-undef
global.fetch = jest.fn().mockImplementation((url) => {
    const href = String(url);
    const route = [...overrides, ...routes].find(({match}) => matches(match, href));

    if (!route) {
        unmatched.push(href);
    }
    return Promise.resolve(respond(route ? route.payload : {}));
});
