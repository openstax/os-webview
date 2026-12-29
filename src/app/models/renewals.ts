import {useState, useEffect} from 'react';
import {fetchFromCMS} from '~/helpers/page-data-utils';
import sfApiFetch from '~/models/sfapi';

export type Adoption = {
    Books: {
        name: string;
        students: number;
        languages?: string[];
    }[];
}

type RenewalStatus = {
    books?: {name: string; languages?: string[]}[];
};

// The CMS doesn't say which language was used; sfapi does, for anyone due to renew
async function loadAdoptions(uuid: string): Promise<Adoption> {
    const [adoptions, status] = await Promise.all([
        fetchFromCMS(`salesforce/renewal?account_uuid=${uuid}`) as Promise<Partial<Adoption>>,
        sfApiFetch('adoptions/renewal-status', '', {
            withCredentials: true
        }) as Promise<RenewalStatus | null>
    ]);
    const used = status?.books ?? [];

    // A failed CMS request has no Books; the form still works without them
    return {
        Books: (adoptions.Books ?? []).map((book) => ({
            ...book,
            languages: used.find(({name}) => name === book.name)?.languages
        }))
    };
}

export default function useAdoptions(uuid?: string) {
    const [adoptions, setAdoptions] = useState<Adoption>();

    useEffect(() => {
        if (uuid) {
            loadAdoptions(uuid).then(setAdoptions);
        }
    }, [uuid]);

    return adoptions;
}
