import React from 'react';
import {assertNotNull} from '~/helpers/data';
import {PAGE_TITLE_SET} from '~/helpers/use-document-head';

// While previewing a draft, Wagtail redirects the editor here with a `?preview`
// query parameter (see the CMS `serve_preview`). Loading Wagtail's userbar on
// the previewed page is what enables live-preview scroll restoration, the
// accessibility/content checker, content metrics, and wagtail-ai's content
// checks on the decoupled front-end (per the Wagtail headless docs). The CMS
// may be on a different origin when API_ORIGIN is set (otherwise this is same-origin).
const apiOrigin = process.env.API_ORIGIN ?? '';
// Under /apps/cms/api/ because that is the only /apps/cms/ path the production
// nginx routes to the CMS backend; other paths proxy to the front-end itself.
// TEMPORARY: the dedicated /apps/cms/api/userbar/* CloudFront behavior (cookies
// forwarded, no cache) isn't deployed yet, so /apps/cms/api/userbar/ strips the
// session cookie and returns blank. Ride the already-deployed, now-unused
// /apps/cms/api/salesforce/reviews/* behavior (cookies forwarded) to test.
// Revert to `${apiOrigin}/apps/cms/api/userbar/` once the CloudFront change ships.
const userbarEndpoint = `${apiOrigin}/apps/cms/api/salesforce/reviews/userbar/`;
const userbarScripts = [
    `${apiOrigin}/static/wagtailadmin/js/vendor.js`,
    `${apiOrigin}/static/wagtailadmin/js/userbar.js`
];

const QUIET_MS = 1000;
const MAX_WAIT_MS = 20000;

// What the checks read. Leaves out class and style, which animations change nonstop.
const CHECKED_ATTRIBUTES = [
    'alt', 'aria-describedby', 'aria-hidden', 'aria-label', 'aria-labelledby',
    'content', 'hidden', 'href', 'role', 'src', 'title'
];

function isPreviewing() {
    return new URLSearchParams(window.location.search).has('preview');
}

function appendScript(parent: HTMLElement, src: string) {
    const script = document.createElement('script');

    script.src = src;
    // Preserve order: vendor.js must run before userbar.js.
    script.async = false;
    parent.appendChild(script);
}

// Wagtail runs its checks once, as soon as the userbar loads, so before the page
// has rendered they would report on index.html's title, description and content.
function usePageIsReady() {
    const [isReady, setIsReady] = React.useState(false);

    React.useEffect(() => {
        const done = () => setIsReady(true);
        const maxWait = window.setTimeout(done, MAX_WAIT_MS);
        let quiet: number | undefined;
        let hasTitle = false;
        const restart = () => {
            if (hasTitle) {
                window.clearTimeout(quiet);
                quiet = window.setTimeout(done, QUIET_MS);
            }
        };
        const onTitle = () => {
            hasTitle = true;
            restart();
        };
        const observer = new MutationObserver(restart);

        document.addEventListener(PAGE_TITLE_SET, onTitle);
        observer.observe(document.documentElement, {
            subtree: true,
            childList: true,
            characterData: true,
            attributeFilter: CHECKED_ATTRIBUTES
        });

        return () => {
            document.removeEventListener(PAGE_TITLE_SET, onTitle);
            observer.disconnect();
            window.clearTimeout(quiet);
            window.clearTimeout(maxWait);
        };
    }, []);

    return isReady;
}

export default function HeadlessUserbar() {
    // Public traffic never previews, so don't mount the loader (or its effect
    // and DOM node) at all outside preview. Gating here rather than inside the
    // effect keeps the div off every public page. The hookless wrapper makes
    // the early return safe: all hooks live in UserbarLoader, which is only
    // mounted while previewing.
    if (!isPreviewing()) {
        return null;
    }

    return <UserbarWhenPageIsReady />;
}

function UserbarWhenPageIsReady() {
    return usePageIsReady() ? <UserbarLoader /> : null;
}

function UserbarLoader() {
    const ref = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        const container = assertNotNull(ref.current);
        let cancelled = false;

        fetch(userbarEndpoint, {credentials: 'include'})
            .then((response) => (response.ok ? response.text() : ''))
            .then((html) => {
                // Guard against double-injection (e.g. effect re-runs), the empty body
                // the endpoint returns for non-admins, and unexpected responses.
                if (
                    cancelled ||
                    !html ||
                    !html.includes('wagtail-userbar') ||
                    container.querySelector('wagtail-userbar')
                ) {
                    return;
                }
                container.innerHTML = html;
                userbarScripts.forEach((src) => appendScript(container, src));
            })
            .catch(() => undefined);

        return () => {
            cancelled = true;
        };
    }, []);

    return <div ref={ref} className="headless-userbar" />;
}
