import React from 'react';
import {render, screen} from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import {Routes, Route} from 'react-router-dom';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import ShellContextProvider from '~/../../test/helpers/shell-context';
import BlogLoader from '~/pages/blog/blog';
import searchCollection from '~/../../test/src/data/search-collection';

const sharedMock = (global.fetch as jest.Mock).getMockImplementation() as typeof fetch;
let searchResults: unknown;

function renderMissingPost() {
    render(
        <MemoryRouter initialEntries={['/blog/teaching-with_openstax-pages']}>
            <ShellContextProvider>
                <Routes>
                    <Route path="/blog/*" element={<BlogLoader />} />
                </Routes>
            </ShellContextProvider>
        </MemoryRouter>
    );
}

function postHeadings() {
    return screen.getAllByRole('heading', {level: 3});
}

describe('blog/article-not-found', () => {
    beforeEach(() => {
        (global.fetch as jest.Mock).mockClear();
        (global.fetch as jest.Mock).mockImplementation((url: string) => {
            if (url.includes('/news/teaching')) {
                return Promise.resolve({ok: false, status: 404});
            }
            if (url.includes('/search/?q=')) {
                return Promise.resolve({ok: true, status: 200, json: () => Promise.resolve(searchResults)});
            }
            return sharedMock(url);
        });
    });
    afterAll(() => {
        (global.fetch as jest.Mock).mockImplementation(sharedMock);
    });

    it('shows up to three posts that match the words in the address, instead of the latest', async () => {
        searchResults = [1, 2, 3, 4].map((id) => ({...searchCollection[0], id, slug: `post-${id}`}));
        renderMissingPost();

        await screen.findByRole('heading', {name: 'This post is no longer available'});
        await screen.findByRole('heading', {name: 'Similar blog posts'});
        expect(postHeadings()).toHaveLength(3);
        expect(screen.queryByRole('heading', {name: 'Latest blog posts'})).toBeNull();
        expect((global.fetch as jest.Mock).mock.calls.map(([url]) => url)).toContainEqual(
            expect.stringContaining('/apps/cms/api/search/?q=teaching%20with%20openstax%20pages')
        );
    });

    it('shows the latest posts when nothing matches', async () => {
        searchResults = [];
        renderMissingPost();

        // The article page shows its own latest posts until it knows the post is missing
        await screen.findByRole('heading', {name: 'This post is no longer available'});
        await screen.findByRole('heading', {name: 'Latest blog posts'});
        expect(screen.queryByRole('heading', {name: 'Similar blog posts'})).toBeNull();
        expect(screen.getAllByRole('heading', {name: 'Latest blog posts'})).toHaveLength(1);
    });

    it('shows the latest posts when the search fails', async () => {
        searchResults = {error: 'no'};
        renderMissingPost();

        // The article page shows its own latest posts until it knows the post is missing
        await screen.findByRole('heading', {name: 'This post is no longer available'});
        await screen.findByRole('heading', {name: 'Latest blog posts'});
    });

    it('searches the blog', async () => {
        searchResults = searchCollection.slice(0, 1);
        renderMissingPost();

        await userEvent.type(await screen.findByRole('textbox'), 'algebra{enter}');
        await screen.findByRole('heading', {level: 1, name: 'Openstax News'});
        expect(screen.queryByText('This post is no longer available')).toBeNull();
    });
});
