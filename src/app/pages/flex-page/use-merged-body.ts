/* eslint-disable camelcase */
import React from 'react';
import {useLocation} from 'react-router-dom';
import useUserContext from '~/contexts/user';
import useLanguageContext from '~/contexts/language';
import {getSubmittedContact, SubmittedContact} from '~/models/submitted-contact';
import {lookupIn} from '~/helpers/merge-tags';
import mergeBody, {tagsIn} from './merge-body';

// Accounts has no request timeout, and a page must not stay blank behind it
export const USER_WAIT_MS = 5000;

type ListFormatter = new (locale: string) => {format(items: string[]): string};

function joinTitles(titles: string[], language: string) {
    // Older Safari lacks ListFormat, and our TypeScript lib doesn't declare it
    const {ListFormat} = Intl as unknown as {ListFormat?: ListFormatter};

    return ListFormat ? new ListFormat(language).format(titles) : titles.join(', ');
}

function submittedBooks(state: unknown, language: string) {
    const titles = (state as {bookTitles?: unknown} | null)?.bookTitles;
    const valid = Array.isArray(titles) && titles.every((title) => typeof title === 'string');

    return valid && titles.length > 0 ? joinTitles(titles, language) : undefined;
}

const PERSONAL_TAGS = ['first_name', 'last_name', 'school'] as const;

const NOT_SUBMITTED: SubmittedContact = {};

// Only the page a form leads to may use what was typed into it. Later pages go
// by the account.
function submittedContact(state: unknown) {
    return (state as {confirmation?: unknown} | null)?.confirmation === true
        ? getSubmittedContact()
        : NOT_SUBMITTED;
}

function needsUser(tags: Set<string>, submitted: SubmittedContact) {
    return PERSONAL_TAGS.some((tag) => tags.has(tag) && !submitted[tag]);
}

function useWaitedTooLong(waiting: boolean) {
    const [tooLong, setTooLong] = React.useState(false);

    React.useEffect(() => {
        if (!waiting) {
            return undefined;
        }
        const timer = window.setTimeout(() => setTooLong(true), USER_WAIT_MS);

        return () => window.clearTimeout(timer);
    }, [waiting]);

    return tooLong;
}

type UserStatus = ReturnType<typeof useUserContext>['userStatus'];

function tagValues(submitted: SubmittedContact, userStatus: UserStatus | undefined) {
    const account: Partial<UserStatus> = userStatus ?? {};

    return {
        first_name: submitted.first_name || account.firstName,
        last_name: submitted.last_name || account.lastName,
        school: submitted.school || account.school
    };
}

// The page body with merge tags filled in, or null while a needed value is unknown.
// A body without tags is returned as is.
export default function useMergedBody<T>(body: T): T | null {
    const {userStatus, userLoaded} = useUserContext();
    const {language} = useLanguageContext();
    const {state} = useLocation();
    const tags = React.useMemo(() => tagsIn(body), [body]);
    const submitted = submittedContact(state);
    const waiting = !userLoaded && needsUser(tags, submitted);
    const tooLong = useWaitedTooLong(waiting);
    const hold = waiting && !tooLong;

    return React.useMemo(() => {
        if (tags.size === 0) {
            return body;
        }
        if (hold) {
            return null;
        }
        const values = {...tagValues(submitted, userStatus), books: submittedBooks(state, language)};

        return mergeBody(body, lookupIn(values));
    }, [body, tags, hold, submitted, userStatus, state, language]);
}
