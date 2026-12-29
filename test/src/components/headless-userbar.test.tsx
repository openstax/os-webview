import React from 'react';
import {act, render, waitFor} from '@testing-library/preact';
import useDocumentHead, {PAGE_TITLE_SET} from '~/helpers/use-document-head';
import HeadlessUserbar from '~/components/headless-userbar/headless-userbar';

function setLocation(pathAndSearch: string) {
    window.history.replaceState({}, '', pathAndSearch);
}

function announceTitle() {
    document.dispatchEvent(new CustomEvent(PAGE_TITLE_SET));
}

function advance(ms: number) {
    act(() => {
        jest.advanceTimersByTime(ms);
    });
}

function renderLoadedPage() {
    jest.useFakeTimers();
    const result = render(<HeadlessUserbar />);

    announceTitle();
    advance(1000);
    jest.useRealTimers();
    return result;
}

describe('HeadlessUserbar', () => {
    afterEach(() => jest.useRealTimers());

    beforeEach(() => {
        setLocation('/');
        (global.fetch as jest.Mock).mockClear();
    });

    it('fetches and injects the userbar when previewing a draft', async () => {
        setLocation('/some-page/?preview=auto');
        (global.fetch as jest.Mock).mockImplementation(() =>
            Promise.resolve({
                ok: true,
                text: () =>
                    Promise.resolve('<wagtail-userbar></wagtail-userbar>')
            })
        );

        const {container} = renderLoadedPage();

        await waitFor(() =>
            expect(container.querySelector('wagtail-userbar')).not.toBeNull()
        );

        const fetchUrl = (global.fetch as jest.Mock).mock.calls[0][0];

        // TEMP: riding the salesforce/reviews/* CloudFront behavior until the
        // dedicated userbar behavior is deployed (see headless-userbar.tsx).
        expect(fetchUrl).toMatch('/apps/cms/api/salesforce/reviews/userbar/');

        const scriptSrcs = Array.from(
            container.querySelectorAll('script')
        ).map((s) => s.getAttribute('src'));

        expect(
            scriptSrcs.some((s) => s?.includes('wagtailadmin/js/vendor.js'))
        ).toBe(true);
        expect(
            scriptSrcs.some((s) => s?.includes('wagtailadmin/js/userbar.js'))
        ).toBe(true);
    });

    it('does nothing when not previewing', () => {
        setLocation('/some-page/');

        const {container} = render(<HeadlessUserbar />);

        expect(global.fetch as jest.Mock).not.toHaveBeenCalled();
        expect(container.querySelector('wagtail-userbar')).toBeNull();
    });

    describe('waiting for the page', () => {
        beforeEach(() => {
            setLocation('/some-page/?preview=auto');
            (global.fetch as jest.Mock).mockResolvedValue({ok: false});
            jest.useFakeTimers();
        });

        it('waits until the page has a title and stops changing', async () => {
            const {container} = render(<HeadlessUserbar />);

            advance(5000);
            expect(global.fetch).not.toHaveBeenCalled();

            announceTitle();
            advance(900);
            container.appendChild(document.createElement('p'));
            await Promise.resolve(); // MutationObserver callbacks are microtasks
            advance(900);
            expect(global.fetch).not.toHaveBeenCalled();

            advance(100);
            expect(global.fetch).toHaveBeenCalledTimes(1);
        });

        it.each([
            ['text', (p: HTMLElement) => {(p.firstChild as Text).data = 'new';}],
            ['an attribute the checks read', (p: HTMLElement) => p.setAttribute('aria-hidden', 'true')]
        ])('waits again when %s changes', async (_, change) => {
            const {container} = render(<HeadlessUserbar />);
            const p = document.createElement('p');

            p.textContent = 'old';
            container.appendChild(p);
            await Promise.resolve();
            announceTitle();
            advance(900);
            change(p);
            await Promise.resolve();
            advance(900);
            expect(global.fetch).not.toHaveBeenCalled();
            advance(100);
            expect(global.fetch).toHaveBeenCalledTimes(1);
        });

        it('keeps waiting on a placeholder title while the CMS is slow', async () => {
            function Page({title}: {title?: string}) {
                useDocumentHead({title});
                return <HeadlessUserbar />;
            }
            const {rerender} = render(<Page />);

            await Promise.resolve();
            advance(6000);
            expect(global.fetch).not.toHaveBeenCalled();

            rerender(<Page title="A slow post" />);
            await Promise.resolve();
            advance(1000);
            expect(document.title).toBe('A slow post - OpenStax');
            expect(global.fetch).toHaveBeenCalledTimes(1);
        });

        it('ignores changes before the page has a title', async () => {
            const {container} = render(<HeadlessUserbar />);

            container.appendChild(document.createElement('p'));
            await Promise.resolve();
            advance(5000);
            expect(global.fetch).not.toHaveBeenCalled();
        });

        it('loads after 20 seconds on a page that never sets a title', () => {
            render(<HeadlessUserbar />);

            advance(19999);
            expect(global.fetch).not.toHaveBeenCalled();
            advance(1);
            expect(global.fetch).toHaveBeenCalledTimes(1);
        });

        it('stops waiting when unmounted', () => {
            const {unmount} = render(<HeadlessUserbar />);

            announceTitle();
            unmount();
            advance(20000);
            expect(global.fetch).not.toHaveBeenCalled();
        });
    });

    it('does not inject when response is empty', async () => {
        setLocation('/some-page/?preview=auto');
        (global.fetch as jest.Mock).mockImplementation(() =>
            Promise.resolve({
                ok: true,
                text: () => Promise.resolve('')
            })
        );

        const {container} = renderLoadedPage();

        await waitFor(() =>
            expect(global.fetch as jest.Mock).toHaveBeenCalled()
        );

        expect(container.querySelector('wagtail-userbar')).toBeNull();
        expect(container.querySelector('script')).toBeNull();
    });

    it('does not inject when response does not contain wagtail-userbar', async () => {
        setLocation('/some-page/?preview=auto');
        (global.fetch as jest.Mock).mockImplementation(() =>
            Promise.resolve({
                ok: true,
                text: () => Promise.resolve('<div>Some other content</div>')
            })
        );

        const {container} = renderLoadedPage();

        await waitFor(() =>
            expect(global.fetch as jest.Mock).toHaveBeenCalled()
        );

        expect(container.querySelector('wagtail-userbar')).toBeNull();
    });

    it('does not inject when wagtail-userbar already exists', async () => {
        setLocation('/some-page/?preview=auto');
        let callCount = 0;

        (global.fetch as jest.Mock).mockImplementation(() => {
            callCount++;
            return Promise.resolve({
                ok: true,
                text: () =>
                    Promise.resolve('<wagtail-userbar></wagtail-userbar>')
            });
        });

        const {container, rerender} = renderLoadedPage();

        await waitFor(() =>
            expect(container.querySelector('wagtail-userbar')).not.toBeNull()
        );

        const scriptCount = container.querySelectorAll('script').length;

        rerender(<HeadlessUserbar />);

        await waitFor(() => expect(callCount).toBeGreaterThanOrEqual(1));

        expect(container.querySelectorAll('script').length).toBe(scriptCount);
    });

    it('handles fetch errors gracefully', async () => {
        setLocation('/some-page/?preview=auto');
        (global.fetch as jest.Mock).mockImplementation(() =>
            Promise.reject(new Error('Network error'))
        );

        const {container} = renderLoadedPage();

        await waitFor(() =>
            expect(global.fetch as jest.Mock).toHaveBeenCalled()
        );

        expect(container.querySelector('wagtail-userbar')).toBeNull();
    });

    it('handles non-ok response', async () => {
        setLocation('/some-page/?preview=auto');
        (global.fetch as jest.Mock).mockImplementation(() =>
            Promise.resolve({
                ok: false,
                text: () => Promise.resolve('<wagtail-userbar></wagtail-userbar>')
            })
        );

        const {container} = renderLoadedPage();

        await waitFor(() =>
            expect(global.fetch as jest.Mock).toHaveBeenCalled()
        );

        expect(container.querySelector('wagtail-userbar')).toBeNull();
    });
});
