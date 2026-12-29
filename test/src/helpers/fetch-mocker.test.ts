import {mockRoute, takeUnmatched} from '../../helpers/fetch-mocker';

const json = async (url: string) => (await fetch(url)).json();

describe('fetch-mocker', () => {
    describe('routes', () => {
        it('answers from the table', async () => {
            expect(await json('https://x/api/v1/impact/books?name=a')).toEqual({books: []});
        });
        it('uses the first route that matches', async () => {
            // blogcollection is listed before /oxmenus/, and the URL fits both
            expect(await json('https://x/blogcollection/oxmenus/')).not.toEqual([]);
        });
    });

    describe('mockRoute', () => {
        it('overrides one route and leaves the others alone', async () => {
            mockRoute('/oxmenus/', ['menu']);

            expect(await json('https://x/oxmenus/')).toEqual(['menu']);
            expect(await json('https://x/api/v1/impact/books')).toEqual({books: []});
        });
        it('forgets the override after the test', async () => {
            expect(await json('https://x/oxmenus/')).toEqual([]);
        });
        it('takes a RegExp', async () => {
            mockRoute(/impact\/books\?name=b$/, {books: ['b']});

            expect(await json('https://x/api/v1/impact/books?name=b')).toEqual({books: ['b']});
            expect(await json('https://x/api/v1/impact/books?name=bb')).toEqual({books: []});
        });
        it('prefers the newest override', async () => {
            mockRoute('/oxmenus/', ['first']);
            mockRoute('/oxmenus/', ['second']);

            expect(await json('https://x/oxmenus/')).toEqual(['second']);
        });
    });

    describe('unmatched requests', () => {
        it('are reported with their URL', async () => {
            await fetch('https://x/no-such-route/');

            expect(takeUnmatched()).toEqual(['https://x/no-such-route/']);
            expect(takeUnmatched()).toEqual([]);
        });
    });
});
