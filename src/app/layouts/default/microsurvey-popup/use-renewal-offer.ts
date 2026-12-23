import React from 'react';
import usePersonalization from '~/contexts/personalization';
import useUserContext from '~/contexts/user';
import {fetchAllBooks} from '~/models/books';
import sfApiFetch from '~/models/sfapi';
import {salesforceTitles, type SalesforceBook} from '~/helpers/books';

type RenewalStatus = {
    eligible: boolean;
    base_year: number;
    books: {name: string; students: number | null; languages?: string[]}[];
};

export type RenewalBook = {
    name: string;
    title: string;
    coverUrl?: string;
    students: number | null;
    languages: string[];
};

export type RenewalOffer = {
    uuid: string;
    baseYear: number;
    books: RenewalBook[];
};

async function loadOffer(uuid: string): Promise<RenewalOffer | undefined> {
    const [status, titles] = await Promise.all([
        sfApiFetch('adoptions/renewal-status', '', {
            withCredentials: true
        }) as Promise<RenewalStatus | null>,
        // Covers are decoration, so ask without them if the CMS is down
        fetchAllBooks.then(salesforceTitles).catch(() => [] as SalesforceBook[])
    ]);

    // An error body has no `eligible`
    if (!status?.eligible) {
        return undefined;
    }

    return {
        uuid,
        baseYear: status.base_year,
        books: status.books.map(({name, students, languages = []}) => {
            const book = titles.find((t) => t.value === name);

            return {
                name,
                title: book?.title ?? name,
                coverUrl: book?.coverUrl,
                students,
                languages
            };
        })
    };
}

export function useRenewalDue() {
    const {has} = usePersonalization();

    return has('role:instructor') && has('adopter:renewal_due');
}

// Defined only for a verified instructor who has not confirmed for the current school year
export default function useRenewalOffer() {
    const {uuid} = useUserContext();
    const due = useRenewalDue();
    const [offer, setOffer] = React.useState<RenewalOffer>();

    React.useEffect(() => {
        if (!uuid || !due) {
            return undefined;
        }
        let cancelled = false;

        loadOffer(uuid).then((loaded) => {
            if (!cancelled) {
                setOffer(loaded);
            }
        });

        return () => {
            cancelled = true;
        };
    }, [uuid, due]);

    return due && offer?.uuid === uuid ? offer : undefined;
}
