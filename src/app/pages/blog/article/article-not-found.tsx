import React from 'react';
import useBlogContext from '../blog-context';
import MoreStories, {BlurbCards} from '../more-stories/more-stories';
import {toBlurbs, SearchResult} from '../search-results/use-all-articles';
import SearchBar from '~/components/search-bar/search-bar';
import Section from '~/components/explore-page/section/section';
import {useDataFromSlug} from '~/helpers/page-data-utils';

const MAX_SIMILAR = 3;

// The words of the missing post's address usually find it under its new name,
// or posts on the same subject
function SimilarOrLatest({slug}: {slug: string}) {
    const words = slug.split(/[-_]+/).join(' ');
    const results = useDataFromSlug<SearchResult[]>(`search/?q=${encodeURIComponent(words)}`, true);

    if (results === undefined) {
        return null;
    }

    if (!Array.isArray(results) || results.length === 0) {
        return <MoreStories exceptSlug={slug} />;
    }

    return (
        <Section className="more-stories" name="Similar blog posts">
            <BlurbCards articles={toBlurbs(results).slice(0, MAX_SIMILAR)} listName="Similar Blog Posts" />
        </Section>
    );
}

export default function ArticleNotFound({slug}: {slug: string}) {
    const {searchFor} = useBlogContext();

    return (
        <React.Fragment>
            <div className="text-content article-not-found">
                <h1>This post is no longer available</h1>
                <p>
                    The story you&rsquo;re looking for may have been moved or taken
                    down. Search the blog, or try one of the posts below.
                </p>
                <SearchBar searchFor={searchFor} amongWhat="blog posts" />
            </div>
            <div className="boxed">
                <SimilarOrLatest key={slug} slug={slug} />
            </div>
        </React.Fragment>
    );
}
