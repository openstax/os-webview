import React from 'react';
import {render, screen, waitFor} from '@testing-library/preact';
import Error404 from '~/pages/404/404';
import useLayoutContext, {LayoutContextProvider} from '~/contexts/layout';
import {PortalContextProvider} from '~/contexts/portal';
import MemoryRouter from '~/../../test/helpers/future-memory-router';

function LayoutName() {
    const {layoutParameters, setLayoutParameters} = useLayoutContext();

    return (
        <div>
            <p>Layout: {String(layoutParameters.name)}</p>
            <button onClick={() => setLayoutParameters({name: 'landing'})}>Use landing</button>
        </div>
    );
}

function renderPage() {
    render(
        <MemoryRouter initialEntries={['/missing']}>
            <PortalContextProvider>
                <LayoutContextProvider>
                    <LayoutName />
                    <Error404 />
                </LayoutContextProvider>
            </PortalContextProvider>
        </MemoryRouter>
    );
}

describe('404', () => {
    it('gives the page the default layout when no page has set one', async () => {
        renderPage();

        screen.getByText('Layout: null');
        await screen.findByText('Uh-oh, no page here');
        await waitFor(() => screen.getByText('Layout: default'));
    });

    it('keeps the layout that is already set', async () => {
        document.title = '';
        renderPage();
        screen.getByRole('button').click();

        // The title is set in an effect, so by then the layout effect has run too
        await waitFor(() => expect(document.title).toBe('404 Not Found - OpenStax'));
        screen.getByText('Layout: landing');
    });
});
