import React from 'react';
import {act, render, screen} from '@testing-library/preact';
import * as Sentry from '@sentry/react';
import {CmsUnreachableError, NotJsonError} from '~/helpers/cms-errors';
import * as BookTitles from '~/models/book-titles';
import * as Retry from '~/helpers/retry';
import {
    fetchFromCMS,
    getUrlFor,
    useDataFromPromise,
    useTextFromSlug
} from '~/helpers/page-data-utils';

jest.mock('@sentry/react', () => ({captureException: jest.fn()}));

const mockFetch = jest.fn();
const realRetry = Retry.default;

global.fetch = mockFetch;
// The real retry, without the wait between attempts
jest.spyOn(Retry, 'default').mockImplementation((fn) => realRetry(fn, 3, 0));

/* eslint-disable max-nested-callbacks */
describe('page-data-utils', () => {
    describe('fetchFromCMS', () => {
        it('handles 404 response', async () => {
            mockFetch.mockResolvedValueOnce({
                status: 404
            });
            (Sentry.captureException as jest.Mock).mockClear();
            expect(await fetchFromCMS('whatever')).toEqual({
                error: new Error('page not found'),
                slug: 'whatever'
            });
            expect(Sentry.captureException).not.toHaveBeenCalled();
        });
        it('returns CmsUnreachableError, reported once, when the fetch rejects', async () => {
            const saveWarn = console.warn;

            console.warn = jest.fn();
            (Sentry.captureException as jest.Mock).mockClear();
            mockFetch.mockClear();
            mockFetch.mockRejectedValue(new TypeError('Load failed'));
            const {error, slug} = await fetchFromCMS('whatever/more');

            expect(slug).toBe('whatever/more');
            expect(error).toBeInstanceOf(CmsUnreachableError);
            expect(error.message).toBe('Couldn\'t reach the CMS for whatever/more');
            expect(error.reason).toBe('Error: Maximum retries exceeded: TypeError: Load failed');
            expect(mockFetch).toHaveBeenCalledTimes(3);
            expect(console.warn).toHaveBeenCalledWith(error.message);
            expect(Sentry.captureException).toHaveBeenCalledTimes(1);
            expect(Sentry.captureException).toHaveBeenCalledWith(error);
            console.warn = saveWarn;
        });
        it('recovers when a retry succeeds without reporting', async () => {
            (Sentry.captureException as jest.Mock).mockClear();
            mockFetch.mockClear();
            mockFetch
                .mockRejectedValueOnce(new TypeError('Failed to fetch'))
                .mockResolvedValueOnce({
                    status: 200,
                    json: () => Promise.resolve({title: 'a page'})
                });
            expect(await fetchFromCMS('whatever')).toEqual({
                title: 'a page',
                slug: 'whatever'
            });
            expect(mockFetch).toHaveBeenCalledTimes(2);
            expect(Sentry.captureException).not.toHaveBeenCalled();
        });
        it('returns NotJsonError, reported once, when the body is not JSON', async () => {
            const saveWarn = console.warn;

            console.warn = jest.fn();
            (Sentry.captureException as jest.Mock).mockClear();
            mockFetch.mockResolvedValueOnce({
                status: 200,
                json: () => Promise.reject(new SyntaxError('Unexpected token <'))
            });
            const {error} = await fetchFromCMS('whatever');

            expect(error).toBeInstanceOf(NotJsonError);
            expect(error.message).toBe('CMS returned no content type instead of JSON (HTTP 200) for whatever');
            expect(Sentry.captureException).toHaveBeenCalledTimes(1);
            expect(Sentry.captureException).toHaveBeenCalledWith(error);
            console.warn = saveWarn;
        });
    });
    describe('fetchFromCMS with a body that is not JSON', () => {
        const saveWarn = console.warn;
        const htmlResponse = (status: number, contentType: string | null) => ({
            status,
            headers: {get: (name: string) => (name === 'content-type' ? contentType : null)},
            json: () => Promise.reject(new SyntaxError('Unexpected token \'<\''))
        });

        beforeEach(() => {console.warn = jest.fn();});
        afterEach(() => {console.warn = saveWarn;});
        it.each([
            [200, 'text/html', 'text/html'],
            [502, 'text/html; charset=utf-8', 'text/html'],
            [502, null, 'no content type']
        ])('reports HTTP %s with content type %s', async (status, header, shown) => {
            mockFetch.mockResolvedValueOnce(htmlResponse(status, header));
            const result = await fetchFromCMS('emergency/');

            expect(result).toEqual({
                error: new Error(`CMS returned ${shown} instead of JSON (HTTP ${status}) for emergency/`),
                slug: 'emergency/'
            });
            expect(console.warn).toHaveBeenCalledWith(result.error.message);
        });
        it('returns the parsed body of a non-OK JSON response', async () => {
            mockFetch.mockResolvedValueOnce({
                status: 400,
                json: () => Promise.resolve({detail: 'bad'})
            });
            expect(await fetchFromCMS('whatever', true)).toEqual({detail: 'bad', slug: 'whatever'});
        });
    });
    describe('getUrlFor', () => {
        it('leaves url as slug if no book found', async () => {
            expect(await getUrlFor('books/originalslug')).toMatch(
                'books/originalslug/?format=json'
            );
        });
        it('uses & when URL already has query params', async () => {
            const url = await getUrlFor('whatever?existing=param');

            expect(url).toContain('existing=param');
            expect(url).toContain('&format=json');
            expect(url).not.toContain('?format=json');
        });
        it('adds draft param when preview query param is present', async () => {
            window.history.replaceState({}, '', '/test?preview=1');
            const url = await getUrlFor('whatever');

            expect(url).toContain('draft=');
            window.history.replaceState({}, '', '/');
        });
        it('retries a failed book lookup on the next call', async () => {
            const getBookTitles = jest.spyOn(BookTitles, 'getBookTitles');

            getBookTitles
                .mockRejectedValueOnce(new Error('temporary failure'))
                .mockResolvedValueOnce([
                    {
                        id: 1,
                        'book_state': 'live',
                        title: 'Book Title',
                        'promote_snippet': [],
                        meta: {
                            slug: 'originalslug',
                            'detail_url': 'https://openstax.org/details/books/originalslug/'
                        }
                    }
                ]);

            await expect(getUrlFor('books/originalslug')).rejects.toThrow('temporary failure');
            await expect(getUrlFor('books/originalslug')).resolves.toMatch(
                'details/books/originalslug/?format=json'
            );
        });
    });
    describe('useDataFromPromise', () => {
        it('sets data to null when promise is missing', async () => {
            function Component() {
                const data = useDataFromPromise(null, 'default');

                return <div>{String(data)}</div>;
            }
            render(<Component />);
            await screen.findByText('null');
        });
        it('sets data to null on rejection', async () => {
            const rejected = Promise.reject(new Error('test error'));

            function Component() {
                const data = useDataFromPromise(rejected, 'default');

                return <div>{String(data)}</div>;
            }
            render(<Component />);
            await screen.findByText('null');
        });
        it('ignores stale rejection after promise changes', async () => {
            let resolveCurrent: (value: string) => void;
            let rejectStale: (reason?: Error) => void;
            const stalePromise = new Promise<string>((_, reject) => {
                rejectStale = reject;
            });
            const currentPromise = new Promise<string>((resolve) => {
                resolveCurrent = resolve;
            });

            function Component({promise}: {promise: Promise<string> | null}) {
                const data = useDataFromPromise(promise, 'default');

                return <div>{String(data)}</div>;
            }

            const {rerender} = render(<Component promise={stalePromise} />);

            rerender(<Component promise={currentPromise} />);
            resolveCurrent!('fresh');
            await screen.findByText('fresh');

            rejectStale!(new Error('late error'));
            await stalePromise.catch(() => null);
            screen.getByText('fresh');
        });
        it('ignores stale resolution after promise changes', async () => {
            let resolveStale: (value: string) => void;
            const stalePromise = new Promise<string>((resolve) => {
                resolveStale = resolve;
            });

            function Component({promise}: {promise: Promise<string> | null}) {
                const data = useDataFromPromise(promise, 'default');

                return <div>{String(data)}</div>;
            }

            const {rerender} = render(<Component promise={stalePromise} />);

            rerender(<Component promise={null} />);
            await screen.findByText('null');

            await act(async () => {
                resolveStale!('stale');
                await stalePromise;
            });

            screen.getByText('null');
        });
    });
    describe('useTextFromSlug', () => {
        function Component() {
            const {text} = useTextFromSlug('whatever');

            return text ? <div>{(text as Error).message}</div> : null;
        }
        const saveInfo = console.info;

        beforeEach(() => {console.info = jest.fn();});
        afterEach(() => {console.info = saveInfo;});
        it('sets text to error when response is not ok', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: false,
                statusText: 'custom status'
            });
            render(<Component />);
            await screen.findByText('custom status');
        });
        it('uses default error message when response is not ok and no statusText', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: false
            });
            render(<Component />);
            await screen.findByText('Failed to load whatever');
        });
        it('sets text to caught fetch error', async () => {
            mockFetch.mockRejectedValueOnce(new Error('expected error'));
            render(<Component />);
            await screen.findByText('expected error');
        });
    });
});
