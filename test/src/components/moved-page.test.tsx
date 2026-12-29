import React from 'react';
import {render, screen, waitFor} from '@testing-library/preact';
import {Routes, Route, useLocation, useNavigate} from 'react-router-dom';
import MovedPage from '~/components/moved-page/moved-page';
import MemoryRouter from '~/../../test/helpers/future-memory-router';

const fetchMock = jest.fn();
const originalFetch = global.fetch;
const originalLocation = window.location;

function answerWith(redirects: Record<string, string>) {
    fetchMock.mockImplementation((url: string) => {
        const location = redirects[new URL(url, 'https://cms.test').searchParams.get('path') as string];

        return Promise.resolve(
            location
                ? {ok: true, status: 200, json: () => Promise.resolve({location})}
                : {ok: false, status: 404}
        );
    });
}

function ShowLocation() {
    const {pathname, search, hash} = useLocation();
    const navigate = useNavigate();

    return (
        <div>
            <p>At {pathname}{search}{hash}</p>
            <button onClick={() => navigate(-1)}>Back</button>
        </div>
    );
}

function renderAt(path: string) {
    render(
        <MemoryRouter initialEntries={['/start', path]} initialIndex={1}>
            <Routes>
                <Route path="/start" element={<ShowLocation />} />
                <Route path="/new-page" element={<ShowLocation />} />
                <Route path="*" element={<MovedPage><p>Not found</p></MovedPage>} />
            </Routes>
        </MemoryRouter>
    );
}

describe('moved-page', () => {
    beforeEach(() => {
        fetchMock.mockReset();
        global.fetch = fetchMock;
    });
    afterEach(() => {
        global.fetch = originalFetch;
        Reflect.defineProperty(window, 'location', {configurable: true, value: originalLocation});
    });

    it('asks the CMS about the path, then shows the message when there is no redirect', async () => {
        answerWith({});
        renderAt('/landing-pages/ünï');

        expect(screen.queryByText('Not found')).toBeNull();
        await screen.findByText('Not found');
        expect(fetchMock.mock.calls[0][0]).toContain('/apps/cms/api/redirects/?path=%2Flanding-pages%2F');
    });

    it('replaces the old address with the new one and keeps the query and hash', async () => {
        answerWith({'/old-page': '/new-page'});
        renderAt('/old-page?utm_source=email#part');

        await screen.findByText('At /new-page?utm_source=email#part');
        screen.getByRole('button').click();
        await screen.findByText('At /start');
    });

    it('prefers the query and hash of the new address, and stays in the app for openstax.org URLs', async () => {
        answerWith({'/old-page': 'https://openstax.org/new-page?a=1#there'});
        renderAt('/old-page?b=2#here');

        await screen.findByText('At /new-page?a=1#there');
    });

    it('leaves the app for other sites', async () => {
        const replace = jest.fn();

        Reflect.defineProperty(window, 'location', {
            configurable: true,
            value: {...originalLocation, origin: originalLocation.origin, search: '', replace}
        });
        answerWith({'/old-page': 'https://example.com/form'});
        renderAt('/old-page');

        await waitFor(() => expect(replace).toHaveBeenCalledWith('https://example.com/form'));
        expect(screen.queryByText('Not found')).toBeNull();
    });

    it('gives up on redirects that point at each other', async () => {
        answerWith({'/a': '/b', '/b': '/a'});
        renderAt('/a');

        await screen.findByText('Not found');
        expect(fetchMock).toHaveBeenCalledTimes(5);
    });
});
