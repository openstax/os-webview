import {useState, useEffect} from 'react';
import {fetchFromCMS} from '~/helpers/page-data-utils';
import sfApiFetch from '~/models/sfapi';

export type Adoption = {
    Books: {
        name: string;
        students: number;
        languages?: string[];
    }[];
    yearsOnFile?: number[];
}

const NO_CONTACT = 404;

type RenewalStatus = {
    code?: number;
    base_year?: number;
    prior_base_year?: number | null;
    reason?: string;
    books?: {name: string; languages?: string[]}[];
};

// The current year and the latest one before it; sfapi doesn't list any earlier ones.
// Undefined when the lookup failed, which is different from having no years on file.
function yearsOnFile(status: RenewalStatus | null) {
    if (status?.code === NO_CONTACT) {
        return [];
    }
    if (!status?.reason) {
        return undefined;
    }
    return [
        status.prior_base_year,
        status.reason === 'already_confirmed_current' ? status.base_year : null
    ].filter((year): year is number => typeof year === 'number');
}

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
        })),
        yearsOnFile: yearsOnFile(status)
    };
}

// Keyed the way the book list names each edition
export function lastCounts({Books}: Adoption) {
    return Object.fromEntries(
        Books.flatMap(({name, students, languages = []}) =>
            [name, ...languages.filter((l) => l !== 'English').map((l) => `${name} [${l}]`)]
                .map((edition) => [edition, students])
        )
    );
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
