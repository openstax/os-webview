import React from 'react';
import * as Sentry from '@sentry/react';
import fetchBooks from '~/models/books';
import {filterLiveBooks, SalesforceBook} from '~/helpers/books';
import {useNavigate, NavigateFunction, useLocation} from 'react-router-dom';
import usePortalContext from '~/contexts/portal';
import {useFormDestination, FormName} from './use-form-destination';

// The book list only supplies the "back to" slug, so a failed lookup
// must not keep the user on the form they just submitted.
async function backToSlug(preselectedTitle: string) {
    // Nothing to look up, so don't wait for (or start) the request
    if (!preselectedTitle) {
        return undefined;
    }
    try {
        const books = await fetchBooks();

        return books.filter(filterLiveBooks).find(
            (entry) => entry.salesforce_abbreviation === preselectedTitle
        )?.slug;
    } catch (error) {
        Sentry.captureException(error);
        return undefined;
    }
}

function afterFormSubmit(
    navigate: NavigateFunction,
    destination: string,
    preselectedTitle: string,
    selectedBooks: SalesforceBook[]
) {
    backToSlug(preselectedTitle).then((slug) => {
        /* Send to Tech Scout with books pre-selected -- Language removed */
        const scoutBooks = selectedBooks.map((sfBook) => sfBook.value.replace(/ *\[.*/, ''));

        navigate(destination, {
            state: {
                confirmation: true,
                book: scoutBooks,
                slug
            }
        });
    });
}

export function useFirstSearchArgument() {
    const {search} = useLocation();

    return decodeURIComponent(search.substring(1).replace(/&.*/, ''));
}

export function useAfterSubmit(
    selectedBooksRef: React.MutableRefObject<SalesforceBook[]>,
    form: FormName
) {
    const navigate = useNavigate();
    const {linkPrefix} = usePortalContext();
    const preselectedTitle = useFirstSearchArgument();
    const destination = `${linkPrefix}${useFormDestination(form)}`;

    return React.useCallback(
        () =>
            afterFormSubmit(
                navigate,
                destination,
                preselectedTitle,
                selectedBooksRef.current
            ),
        [navigate, destination, selectedBooksRef, preselectedTitle]
    );
}
