import React from 'react';
import {render, screen, waitFor} from '@testing-library/preact';
import {Routes, Route, Navigate, useLocation, useNavigate, useParams} from 'react-router-dom';
import MovedPage from '~/components/moved-page/moved-page';
import {PortalContextProvider} from '~/contexts/portal';
import InPortal from '~/../../test/helpers/in-portal';
import MemoryRouter from '~/../../test/helpers/future-memory-router';

const capture = jest.fn();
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

// As page-routes does
function GeneralRedirect() {
    return <Navigate to={`/${useParams()['*']}`} replace />;
}

function NotFound() {
    const navigate = useNavigate();

    return (
        <MovedPage>
            <p>Not found</p>
            <button onClick={() => navigate('/old-page')}>Old page</button>
        </MovedPage>
    );
}

function mockLocationReplace() {
    const replace = jest.fn();

    Reflect.defineProperty(window, 'location', {
        configurable: true,
        value: {...originalLocation, origin: originalLocation.origin, search: '', replace}
    });
    return replace;
}

function renderAt(path: string) {
    render(
        <MemoryRouter initialEntries={['/start', path]} initialIndex={1}>
            <PortalContextProvider>
                <Routes>
                    <Route path="/start" element={<ShowLocation />} />
                    <Route path="/new-page" element={<ShowLocation />} />
                    <Route path="/general/*" element={<GeneralRedirect />} />
                    <Route path="*" element={<NotFound />} />
                </Routes>
            </PortalContextProvider>
        </MemoryRouter>
    );
}

describe('moved-page', () => {
    beforeEach(() => {
        fetchMock.mockReset();
        capture.mockReset();
        Reflect.set(window, 'posthog', {__loaded: true, capture});
        global.fetch = fetchMock;
    });
    afterEach(() => {
        Reflect.deleteProperty(window, 'posthog');
        global.fetch = originalFetch;
        Reflect.defineProperty(window, 'location', {configurable: true, value: originalLocation});
    });

    it('asks the CMS about the path, then shows the message when there is no redirect', async () => {
        answerWith({});
        renderAt('/landing-pages/ünï');

        expect(screen.queryByText('Not found')).toBeNull();
        await screen.findByText('Not found');
        expect(fetchMock.mock.calls[0][0]).toContain('/apps/cms/api/redirects/?path=%2Flanding-pages%2F');
        await waitFor(() => expect(capture.mock.calls).toEqual([
            ['page_not_found', {path: expect.stringMatching(/^\/landing-pages\//), reason: 'no_redirect'}]
        ]));
    });

    it('replaces the old address with the new one and keeps the query and hash', async () => {
        answerWith({'/old-page': '/new-page'});
        renderAt('/old-page?utm_source=email#part');

        await screen.findByText('At /new-page?utm_source=email#part');
        await waitFor(() => expect(capture.mock.calls).toEqual([
            ['moved_page_redirected', {'from_path': '/old-page', 'to_url': '/new-page'}]
        ]));
        screen.getByRole('button').click();
        await screen.findByText('At /start');
    });

    it('prefers the query and hash of the new address, and stays in the app for openstax.org URLs', async () => {
        answerWith({'/old-page': 'https://openstax.org/new-page?a=1#there'});
        renderAt('/old-page?b=2#here');

        await screen.findByText('At /new-page?a=1#there');
    });

    it.each([
        ['https://example.com/form', 'https://example.com/form?utm_source=email#part'],
        ['//example.com/form', 'https://example.com/form?utm_source=email#part'],
        ['https://example.com/form?a=1#there', 'https://example.com/form?a=1#there'],
        ['/documents/file.pdf', 'https://dev.openstax.org/documents/file.pdf?utm_source=email#part'],
        ['/accounts/profile', 'https://dev.openstax.org/accounts/profile?utm_source=email#part']
    ])('leaves the app for %s', async (location, destination) => {
        const replace = mockLocationReplace();

        answerWith({'/old-page': location});
        renderAt('/old-page?utm_source=email#part');

        await waitFor(() => expect(replace).toHaveBeenCalledWith(destination));
        expect(screen.queryByText('Not found')).toBeNull();
    });

    it('gives up on redirects that point at each other, but still follows the next old address', async () => {
        answerWith({'/a': '/b', '/b': '/a', '/old-page': '/new-page'});
        renderAt('/a');

        await screen.findByText('Not found');
        expect(fetchMock).toHaveBeenCalledTimes(5);

        screen.getByRole('button', {name: 'Old page'}).click();
        await screen.findByText('At /new-page');
    });

    it('looks up the address without the portal, and stays in the portal', async () => {
        answerWith({'/blog/old-post': '/blog/new-post'});
        render(
            <MemoryRouter initialEntries={['/my-portal/blog/old-post']}>
                <PortalContextProvider>
                    <InPortal portal="my-portal">
                        <Routes>
                            <Route path="/my-portal/blog/new-post" element={<ShowLocation />} />
                            <Route path="*" element={<NotFound />} />
                        </Routes>
                    </InPortal>
                </PortalContextProvider>
            </MemoryRouter>
        );

        await screen.findByText('At /my-portal/blog/new-post');
    });

    it('shows the message for a redirect to the same page', async () => {
        answerWith({'/old-page': '/old-page?a=1'});
        renderAt('/old-page');

        await screen.findByText('Not found');
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(capture.mock.calls).toEqual([
            ['page_not_found', {path: '/old-page', reason: 'redirect_loop'}]
        ]));
    });

    it('gives up when one of the app\'s own redirects is part of the loop', async () => {
        answerWith({'/a': '/general/a'});
        renderAt('/a');

        await screen.findByText('Not found');
        expect(fetchMock).toHaveBeenCalledTimes(5);
    });

    it('tells a failed lookup apart from a missing redirect', async () => {
        fetchMock.mockResolvedValue({ok: false, status: 502, json: () => Promise.reject(new SyntaxError('html'))});
        renderAt('/old-page');

        await screen.findByText('Not found');
        await waitFor(() => expect(capture).toHaveBeenCalledWith(
            'page_not_found', {path: '/old-page', reason: 'lookup_failed'}
        ));
    });

    it('sends the event once PostHog loads', async () => {
        Reflect.deleteProperty(window, 'posthog');
        answerWith({'/old-page': '/new-page'});
        renderAt('/old-page');

        await screen.findByText('At /new-page');
        Reflect.set(window, 'posthog', {__loaded: true, capture});
        await waitFor(() => expect(capture).toHaveBeenCalledWith(
            'moved_page_redirected', {'from_path': '/old-page', 'to_url': '/new-page'}
        ));
    });
});
