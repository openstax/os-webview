import React from 'react';
import {Navigate, useLocation} from 'react-router-dom';
import {useDataFromSlug} from '~/helpers/page-data-utils';
import linkHelper from '~/helpers/link';

type Lookup = {location?: string; error?: unknown};

// Two redirects can point at each other
const MAX_HOPS = 5;

function LeaveFor({url}: {url: string}) {
    React.useEffect(() => window.location.replace(url), [url]);

    return null;
}

function Follow({location, hops}: {location: string; hops: number}) {
    const {search, hash} = useLocation();
    const destination = linkHelper.stripOpenStaxDomain(location);

    if (!destination.startsWith('/')) {
        return <LeaveFor url={destination} />;
    }

    const url = new URL(destination, window.location.origin);

    return (
        <Navigate
            to={{pathname: url.pathname, search: url.search || search, hash: url.hash || hash}}
            state={{hops: hops + 1}}
            replace
        />
    );
}

function LookUp({pathname, hops, children}: React.PropsWithChildren<{pathname: string; hops: number}>) {
    const result = useDataFromSlug<Lookup>(`redirects/?path=${encodeURIComponent(pathname)}`, true);

    if (!result) {
        return null;
    }

    return result.location ? <Follow location={result.location} hops={hops} /> : <>{children}</>;
}

// Wrap a not-found message in this. A page that was renamed in the CMS has a
// redirect from its old address, which the server follows only for crawlers.
export default function MovedPage({children}: React.PropsWithChildren<object>) {
    const {pathname, state} = useLocation();
    const hops = (state as {hops?: number} | null)?.hops ?? 0;

    if (hops >= MAX_HOPS) {
        return <>{children}</>;
    }

    return <LookUp key={pathname} pathname={pathname} hops={hops}>{children}</LookUp>;
}
