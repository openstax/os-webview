import React from 'react';
import '@testing-library/jest-dom';
import {describe, it} from '@jest/globals';
import {fireEvent, render, screen, waitFor} from '@testing-library/preact';
import {useNavigate} from 'react-router-dom';
import PinnedArticle from '~/pages/blog/pinned-article/pinned-article';
import {LatestBlurbs} from '~/pages/blog/more-stories/more-stories';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import SearchResults from '~/pages/blog/search-results/search-results';
import * as PDU from '~/helpers/page-data-utils';
import * as AS from '~/pages/blog/article-summary/article-summary';

jest.mock('~/pages/blog/pinned-article/pinned-article', () => jest.fn());
jest.mock('~/pages/blog/more-stories/more-stories', () => ({
    LatestBlurbs: jest.fn()
}));

function Component({entry = '/blog/?q=education'}: {entry?: string}) {
    return (
        <MemoryRouter initialEntries={[entry]}>
            <SearchResults />
        </MemoryRouter>
    );
}

function twelveArticles() {
    /* eslint-disable-next-line camelcase */
    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((id) => ({
        id,
        slug: `slug-${id}`,
        collections: [],
        article_subjects: [] // eslint-disable-line camelcase
    }));
}

// search/v2/ returns one page of `results` plus a server-side `total`; a
// fixture standing in for "12 matching articles" now has to hand back only
// page 1's worth (10) with total: 12, the same split the real endpoint does.
function searchV2Envelope(results: unknown[], total = results.length) {
    return {sources: {news: {total, results}}};
}

describe('search-results', () => {
    it('renders no results when there are no articles', async () => {
        jest.spyOn(PDU, 'fetchFromCMS').mockResolvedValueOnce(searchV2Envelope([]));
        render(<Component />);
        await screen.findByText('No matching blog posts found');
        // Discovery content is offered alongside the no-results message.
        expect(PinnedArticle).toHaveBeenCalled();
        expect(LatestBlurbs).toHaveBeenCalled();
        jest.clearAllMocks();
    });
    it('does not flash no-results while a search is still loading', async () => {
        // A fetch that never resolves keeps the component in its loading state.
        jest.spyOn(PDU, 'fetchFromCMS').mockReturnValue(new Promise(() => undefined));
        render(<Component />);

        expect(
            screen.queryByText('No matching blog posts found')
        ).not.toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('Searching blog posts');
        jest.clearAllMocks();
    });
    it('renders with paginator context when there are articles', async () => {
        jest.spyOn(PDU, 'fetchFromCMS').mockResolvedValueOnce(searchV2Envelope(twelveArticles().slice(0, 10), 12));
        const spyArticleSummary = jest.spyOn(AS, 'default');

        render(<Component />);

        expect(await screen.findAllByText('Read more')).toHaveLength(10);
        screen.getByText('1-10 of 12', {exact: false});
        expect(spyArticleSummary).toHaveBeenCalledTimes(10);
    });
    it('announces the result count to screen readers', async () => {
        jest.spyOn(PDU, 'fetchFromCMS').mockResolvedValueOnce(searchV2Envelope(twelveArticles().slice(0, 10), 12));

        render(<Component />);

        await waitFor(() =>
            expect(screen.getByRole('status')).toHaveTextContent('12 blog posts found')
        );
        jest.clearAllMocks();
    });

    it('announces singular result count when only one result (line 46)', async () => {
        const oneArticle = [{
            id: 1,
            slug: 'single-article',
            collections: [],
            article_subjects: [] // eslint-disable-line camelcase
        }];

        jest.spyOn(PDU, 'fetchFromCMS').mockResolvedValueOnce(searchV2Envelope(oneArticle));

        render(<Component />);

        await waitFor(() =>
            expect(screen.getByRole('status')).toHaveTextContent('1 blog post found')
        );
        jest.clearAllMocks();
    });
    it('moves focus to the first result on an explicit search', async () => {
        jest.spyOn(PDU, 'fetchFromCMS').mockResolvedValueOnce(searchV2Envelope(twelveArticles().slice(0, 10), 12));

        render(<Component entry="/blog/?q=education" />);

        await waitFor(
            () => expect(document.activeElement?.tagName).toBe('A')
        );
        jest.clearAllMocks();
    });
    it('does not steal focus when results come from facets, not a query', async () => {
        jest.spyOn(PDU, 'fetchFromCMS').mockResolvedValueOnce(searchV2Envelope(twelveArticles().slice(0, 10), 12));

        render(<Component entry="/blog/?subjects=Math" />);

        await screen.findAllByText('Read more');
        expect(document.activeElement?.tagName).not.toBe('A');
        jest.clearAllMocks();
    });

    describe('paging', () => {
        let matches: Record<string, number>;
        let requests: string[];

        function NewSearch() {
            const navigate = useNavigate();

            return <button onClick={() => navigate('/blog/?q=narrow')}>new search</button>;
        }

        // Answers like search/v2/: a page past the end is empty but keeps the total
        function serverPage(slug: string) {
            const params = new URL(slug, 'https://example.com/').searchParams;
            const q = params.get('q') as string;
            const end = Number(params.get('page')) * 10;

            requests.push(`${q} page ${params.get('page')}`);
            return searchV2Envelope(
                twelveArticles().slice(0, matches[q]).slice(end - 10, end), matches[q]
            );
        }

        beforeEach(() => {
            matches = {education: 12, narrow: 12};
            requests = [];
            jest.spyOn(PDU, 'fetchFromCMS').mockImplementation(
                (slug: string) => Promise.resolve(serverPage(slug))
            );
            render(
                <MemoryRouter initialEntries={['/blog/?q=education']}>
                    <NewSearch />
                    <SearchResults />
                </MemoryRouter>
            );
        });
        afterEach(() => jest.restoreAllMocks());

        it('requests only page 1 of a new search', async () => {
            fireEvent.click(await screen.findByRole('button', {name: 'Next'}));
            await screen.findByText('11-12 of 12', {exact: false});
            fireEvent.click(screen.getByRole('button', {name: 'new search'}));
            await screen.findByText('1-10 of 12', {exact: false});
            expect(requests).toEqual(['education page 1', 'education page 2', 'narrow page 1']);

            fireEvent.click(screen.getByRole('button', {name: 'Next'}));
            await screen.findByText('11-12 of 12', {exact: false});
            expect(requests).toContain('narrow page 2');
        });
        it('goes to the last page when results shrink under the pager', async () => {
            await screen.findByRole('button', {name: 'Next'});
            matches.education = 1;
            fireEvent.click(screen.getByRole('button', {name: 'Next'}));

            await screen.findByText('1-1 of 1', {exact: false});
            expect(screen.getAllByText('Read more')).toHaveLength(1);
            expect(screen.queryByText('No matching blog posts found')).not.toBeInTheDocument();
            expect(requests).toEqual(['education page 1', 'education page 2', 'education page 1']);
        });
    });
});
