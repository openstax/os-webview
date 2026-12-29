import React from 'react';
import {useLocation, useNavigate, useNavigationType, NavigationType} from 'react-router-dom';
import {useDataFromSlug} from '~/helpers/page-data-utils';
import linkHelper from '~/helpers/link';
import {captureEventWhenLoaded} from '~/helpers/posthog';
import usePortalContext, {pathAfterPrefix} from '~/contexts/portal';

type Lookup = {location?: string; error?: Error};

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

// Query strings can hold personal data, so they stay out of the events
function withoutQuery(url: string) {
    return url.split(/[?#]/)[0];
}

type Reason = 'no_redirect' | 'lookup_failed' | 'redirect_loop';

function NotFound({reason, children}: React.PropsWithChildren<{reason: Reason}>) {
    const {pathname} = useLocation();

    React.useEffect(
        () => captureEventWhenLoaded('page_not_found', {'path': pathname, reason}),
        [pathname, reason]
    );

    return <>{children}</>;
}

function GoTo({destination}: {destination: string}) {
    const navigate = useNavigate();
    const {pathname} = useLocation();

    React.useEffect(() => {
        captureEventWhenLoaded('moved_page_redirected', {
            'from_path': pathname,
            'to_url': withoutQuery(destination)
        });
        if (destination.startsWith('/')) {
            hops += 1;
            navigate(destination, {replace: true});
        } else {
            window.location.replace(destination);
        }
    }, [destination, navigate, pathname]);

    return null;
}

function Follow({location, children}: React.PropsWithChildren<{location: string}>) {
    const destination = useDestination(location);
    const isThisPage = withoutQuery(destination) === useLocation().pathname;

    return isThisPage ?
        <NotFound reason="redirect_loop">{children}</NotFound> :
        <GoTo destination={destination} />;
}

function LookUp({pathname, children}: React.PropsWithChildren<{pathname: string}>) {
    const {portalPrefix} = usePortalContext();
    // The CMS stores old addresses without the portal
    const path = pathAfterPrefix(pathname, portalPrefix);
    const result = useDataFromSlug<Lookup>(`redirects/?path=${encodeURIComponent(path)}`, true);

    if (!result) {
        return null;
    }

    if (result.location) {
        return <Follow location={result.location}>{children}</Follow>;
    }

    const reason = result.error?.message === 'page not found' ? 'no_redirect' : 'lookup_failed';

    return <NotFound reason={reason}>{children}</NotFound>;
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
        return <NotFound reason="redirect_loop">{children}</NotFound>;
    }

    return <LookUp key={pathname} pathname={pathname}>{children}</LookUp>;
}
