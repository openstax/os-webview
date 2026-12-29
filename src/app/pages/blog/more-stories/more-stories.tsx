import React from 'react';
import ArticleSummary, {
    blurbModel,
    PopulatedBlurbModel
} from '../article-summary/article-summary';
import useLatestBlogEntries from '~/models/blog-entries';
import useBlogContext from '../blog-context';
import usePortalContext from '~/contexts/portal';
import './more-stories.scss';
import Section from '~/components/explore-page/section/section';

export function BlurbCards({articles, listName, openInNewWindow}: {
    articles: PopulatedBlurbModel[];
    listName: string;
    openInNewWindow?: boolean;
}) {
    const {setPath} = useBlogContext();

    return (
        <div className="latest-blurbs cards" data-analytics-content-list={listName}>
            {articles.map((article) => (
                <div className="card" key={article.articleSlug}>
                    <ArticleSummary {...{...article, setPath, openInNewWindow, HeadTag: 'h3'}} />
                </div>
            ))}
        </div>
    );
}

export function LatestBlurbs({
    page,
    pageSize,
    exceptSlug = '',
    openInNewWindow
}: {
    page: number;
    pageSize: number;
    exceptSlug?: string;
    openInNewWindow?: boolean;
}) {
    const numberNeeded = page * pageSize;
    const latestStories = useLatestBlogEntries(numberNeeded);
    const {topicStories} = useBlogContext();

    if (!latestStories) {
        return null;
    }

    const articles = (topicStories.length ? topicStories : latestStories)
        .map(blurbModel)
        .filter((article) => exceptSlug !== article.articleSlug)
        .slice((page - 1) * pageSize, numberNeeded) as PopulatedBlurbModel[];

    return <BlurbCards articles={articles} listName="Latest Blog Posts" openInNewWindow={openInNewWindow} />;
}

export default function MoreStories({
    exceptSlug,
    subhead
}: {
    exceptSlug: string;
    subhead?: Parameters<typeof Section>[0]['topicHeading'];
}) {
    const {linkPrefix} = usePortalContext();

    return (
        <Section
            className="more-stories"
            name="Latest blog posts"
            topicHeading={subhead}
        >
            <LatestBlurbs page={1} pageSize={3} exceptSlug={exceptSlug} />
            <div className="button-row">
                <a
                    className="btn primary"
                    href={`${linkPrefix}/blog/latest`}
                    data-analytics-link="blog_latest"
                >
                    View more of the latest
                </a>
            </div>
        </Section>
    );
}
