import React from 'react';
import useDocumentHead from '~/helpers/use-document-head';
import useLayoutContext from '~/contexts/layout';
import MovedPage from '~/components/moved-page/moved-page';

export default function Page() {
    return (
        <MovedPage>
            <NotFound />
        </MovedPage>
    );
}

function NotFound() {
    useDocumentHead({
        title: '404 Not Found - OpenStax',
        noindex: true
    });
    const {layoutParameters, setLayoutParameters} = useLayoutContext();

    React.useEffect(() => {
        if (layoutParameters?.name === null) {
            setLayoutParameters?.();
        }
    }, [layoutParameters?.name, setLayoutParameters]);

    return (
        <main className="not-found no-style page">
            <img
                className="strips" src="/dist/images/components/strips.svg"
                height="10" alt="" role="presentation"
            />
            <div className="boxed">
                <h1>Uh-oh, no page here</h1>
                <p>
                    Kudos on your desire to explore! Unfortunately, we don&apos;t have a page to go
                    with that particular location.
                </p>
            </div>
        </main>
    );
}
