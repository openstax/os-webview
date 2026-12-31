import React from 'react';
import {useLocation} from 'react-router-dom';
import useBlogContext from '../blog-context';
import useBlogSearchParams from '../use-blog-search-params';
import ArticleSummary, {
    ArticleSummaryData
} from '../article-summary/article-summary';
import usePaginatorContext, {
    PaginatorContextProvider
} from '~/components/paginator/paginator-context';
import {PaginatorControls} from '~/components/paginator/search-results/paginator';
import NoResults from './no-results';
import useAllArticles from './use-all-articles';
import './search-results.scss';

function ArticleCard({article}: {article: ArticleSummaryData}) {
    const {setPath} = useBlogContext();

    return (
        <div className="card" key={article.articleSlug}>
            <ArticleSummary {...{...article, setPath}} />
        </div>
    );
}

function statusMessage(isLoading: boolean, count: number) {
    if (isLoading) {
        return 'Searching blog posts';
    }
    if (count === 0) {
        return 'Your search returned no blog posts';
    }
    return `${count} blog ${count === 1 ? 'post' : 'posts'} found`;
}

// Page clicks are local paginator state and never touch the URL, so a location
// change always means a new search, not just a page turn. The paginator only
// resets after the render that sees the new search, so report page 1 until then
// or that render would fetch the old page of the new search.
function usePageOfSearch() {
    const {currentPage, setCurrentPage} = usePaginatorContext();
    const location = useLocation();
    const [pagedLocation, setPagedLocation] = React.useState(location);

    React.useEffect(() => {
        setCurrentPage(1);
        setPagedLocation(location);
    }, [location, setCurrentPage]);

    return pagedLocation === location ? currentPage : 1;
}

function ResultsForPage() {
    const {resultsPerPage, setCurrentPage} = usePaginatorContext();
    const page = usePageOfSearch();
    const {articles, isLoading, total} = useAllArticles(page, resultsPerPage);
    const {q} = useBlogSearchParams();
    const regionRef = React.useRef<HTMLDivElement>(null);
    const focusedForQuery = React.useRef<string | undefined>(undefined);

    // The pager stays usable while results load, so a page can turn out to be
    // past the end once the new total arrives.
    React.useEffect(() => {
        const lastPage = Math.ceil(total / resultsPerPage);

        if (!isLoading && total > 0 && page > lastPage) {
            setCurrentPage(lastPage);
        }
    }, [isLoading, total, page, resultsPerPage, setCurrentPage]);

    // Move focus to the first result only when the search query changes (an
    // explicit search), never when a facet is toggled. Yanking focus on a
    // facet change would pull keyboard/screen-reader users out of the filter
    // bar (WCAG 3.2.2 On Input).
    React.useEffect(() => {
        if (isLoading || articles.length === 0 || focusedForQuery.current === q) {
            return;
        }
        focusedForQuery.current = q;
        regionRef.current?.querySelector<HTMLAnchorElement>('a')?.focus();
    }, [isLoading, articles, q]);

    const showNoResults = !isLoading && total === 0;

    return (
        <div className="search-results" ref={regionRef} aria-busy={isLoading}>
            <div className="sr-only" role="status" aria-live="polite">
                {statusMessage(isLoading, total)}
            </div>
            {showNoResults && <NoResults />}
            {articles.length > 0 && (
                <React.Fragment>
                    <div className="boxed cards">
                        {articles.map((article) => (
                            <ArticleCard key={article.articleSlug} article={article} />
                        ))}
                    </div>
                    <PaginatorControls items={total} />
                </React.Fragment>
            )}
        </div>
    );
}

export default function SearchResults() {
    return (
        <PaginatorContextProvider contextValueParameters={{resultsPerPage: 10}}>
            <ResultsForPage />
        </PaginatorContextProvider>
    );
}
