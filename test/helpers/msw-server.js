/* global global, jest */
import {setupServer} from 'msw/node';
import {rest} from 'msw';
import {fetch as realFetch} from 'whatwg-fetch';
import flags from '../src/data/flags';

// Routes that have moved off fetch-mocker.js. Add new routes here, not there.
export const handlers = [
    rest.get('*/oxmenus/', (_req, res, ctx) => res(ctx.json([]))),
    rest.get('*/donations/sitebanner/', (_req, res, ctx) => res(ctx.json([]))),
    rest.get('*/flags*', (_req, res, ctx) => res(ctx.json(flags))),
    rest.get('*/api/v1/impact/books*', (_req, res, ctx) => res(ctx.json({books: []})))
];

// Every route that has not moved yet still goes through the old mocker.
const legacyFetch = global.fetch.getMockImplementation();
const legacyPayload = async (url) => (await legacyFetch(url)).json();

export const unmatched = [];

export const legacyRoute = rest.all('*', async (req, res, ctx) =>
    res(ctx.json(await legacyPayload(req.url.href)))
);

// Once the old mocker is gone, this is the last handler: it records the request
// and answers 599 so the code under test sees a failure.
export const strictRoute = rest.all('*', (req, res, ctx) => {
    unmatched.push(`${req.method} ${req.url.href}`);
    return res(ctx.status(599));
});

export const server = setupServer(...handlers, legacyRoute);

// jest.fn keeps `fetch.mock.calls` and `mockResolvedValue` working for the tests that use them
export function installFetch() {
    global.fetch = jest.fn((...args) => realFetch(...args));
}
