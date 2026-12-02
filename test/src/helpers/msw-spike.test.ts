import {rest} from 'msw';
import cmsFetch from '~/helpers/cms-fetch';
import {server, handlers, strictRoute, unmatched} from '../../helpers/msw-server';

describe('msw handlers', () => {
    it('serves a migrated route', async () => {
        expect(await cmsFetch('oxmenus/')).toEqual([]);
    });

    it('lets one test override a route', async () => {
        server.use(rest.get('*/oxmenus/', (_req, res, ctx) => res(ctx.json([{id: 1}]))));
        expect(await cmsFetch('oxmenus/')).toEqual([{id: 1}]);
    });

    it('resets the override for the next test', async () => {
        expect(await cmsFetch('oxmenus/')).toEqual([]);
    });

    it('still serves routes that have not moved yet', async () => {
        const footer = await cmsFetch('footer');

        expect(footer).toBeTruthy();
    });

    it('runs the real retry code when the network fails once', async () => {
        let calls = 0;

        server.use(
            rest.get('*/oxmenus/', (_req, res, ctx) => {
                calls += 1;
                return calls === 1 ? res.networkError('offline') : res(ctx.json([{id: 2}]));
            })
        );
        expect(await cmsFetch('oxmenus/')).toEqual([{id: 2}]);
        expect(calls).toBe(2);
    });

    describe('with the old mocker removed', () => {
        beforeEach(() => {
            server.resetHandlers(...handlers, strictRoute);
        });

        it('records an unmatched request with its URL', async () => {
            const response = await fetch('https://dev.openstax.org/not/a/route');

            expect(response.status).toBe(599);
            expect(unmatched).toEqual(['GET https://dev.openstax.org/not/a/route']);
            unmatched.splice(0);
        });
    });
});
