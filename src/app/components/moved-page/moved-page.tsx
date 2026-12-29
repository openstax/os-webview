import React from 'react';
import {useLocation, useNavigate, useNavigationType, NavigationType} from 'react-router-dom';
import {useDataFromSlug} from '~/helpers/page-data-utils';
import linkHelper from '~/helpers/link';
import usePortalContext, {pathAfterPrefix} from '~/contexts/portal';

type Lookup = {location?: string; error?: unknown};

// Two redirects can point at each other
const MAX_HOPS = 5;

// Kept here because the app's own redirects, like /general/x to /x, can sit
// between two hops and drop the router's location state
let hops = 0;

function useDestination(location: string) {
    const {search, hash} = useLocation();
    const {hrefInPortal} = usePortalContext();
    const url = new URL(hrefInPortal(location), window.location.origin);

    url.search ||= search;
    url.hash ||= hash;
    return linkHelper.stripOpenStaxDomain(url.href);
}

function GoTo({destination}: {destination: string}) {
    const navigate = useNavigate();

    React.useEffect(() => {
        if (destination.startsWith('/')) {
            hops += 1;
            navigate(destination, {replace: true});
        } else {
            window.location.replace(destination);
        }
    }, [destination, navigate]);

    return null;
}

function Follow({location, children}: React.PropsWithChildren<{location: string}>) {
    const destination = useDestination(location);
    const isThisPage = destination.split(/[?#]/)[0] === useLocation().pathname;

    return isThisPage ? <>{children}</> : <GoTo destination={destination} />;
}

function LookUp({pathname, children}: React.PropsWithChildren<{pathname: string}>) {
    const {portalPrefix} = usePortalContext();
    // The CMS stores old addresses without the portal
    const path = pathAfterPrefix(pathname, portalPrefix);
    const result = useDataFromSlug<Lookup>(`redirects/?path=${encodeURIComponent(path)}`, true);

    if (!result) {
        return null;
    }

    return result.location ? <Follow location={result.location}>{children}</Follow> : <>{children}</>;
}

// Wrap a not-found message in this. A page that was renamed in the CMS has a
// redirect from its old address, which the server follows only for crawlers.
export default function MovedPage({children}: React.PropsWithChildren<object>) {
    const {pathname} = useLocation();
    // Redirects replace the address, so anything else is the visitor's own move
    const isNewVisit = useNavigationType() !== NavigationType.Replace;

    React.useEffect(() => {
        if (isNewVisit) {
            hops = 0;
        }
    }, [isNewVisit, pathname]);

    if (!isNewVisit && hops >= MAX_HOPS) {
        return <>{children}</>;
    }

    return <LookUp key={pathname} pathname={pathname}>{children}</LookUp>;
}
