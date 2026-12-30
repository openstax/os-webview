import {useState, useMemo, useEffect} from 'react';
import * as Sentry from '@sentry/react';
import sfApiFetch from '~/models/sfapi';

export const schoolTypeValues = [
    'College/University (4)',
    'Technical/Community College (2)',
    'Career School/For-Profit (2)',
    'High School',
    'K-12 School',
    'Home School',
    'Other'
] as const;

// sfapi rejects a shorter query with a 422
export const MINIMUM_QUERY_LENGTH = 3;
// sfapi returns at most this many schools and does not say when it left some out
const SFAPI_RESULT_LIMIT = 50;
const DEBOUNCE_MS = 200;
const EMAIL_DEBOUNCE_MS = 500;

export type SchoolSuggestion = {
    id: string;
    name: string;
    type: string;
    location: string;
    place: string;
    total_school_enrollment: string;
};

type SFSchool = {
    id: string;
    name: string;
    type: string;
    country: string | null;
    state?: string | null;
    city?: string | null;
    total_school_enrollment?: number | null;
};

type SFSchoolsResponse = {schools?: SFSchool[]; code?: number};

export type SearchStatus = 'idle' | 'loading' | 'ready' | 'error';

type Answer = {
    query: string;
    schools: SchoolSuggestion[];
    isTruncated: boolean;
};

function isDomestic(country: SFSchool['country']) {
    return Boolean(country?.startsWith('United States'));
}

// Salesforce counts territories as domestic, and sfapi gives us only the country.
function locationOf(country: SFSchool['country']) {
    return isDomestic(country) ? 'Domestic' : 'Foreign';
}

function placeOf({city, state, country}: SFSchool) {
    return [city, state, isDomestic(country) && state ? null : country]
        .filter(Boolean)
        .join(', ');
}

// The form field is a string, empty when sfapi withholds the number or has none.
function enrollmentOf(enrollment: SFSchool['total_school_enrollment']) {
    return typeof enrollment === 'number' ? String(enrollment) : '';
}

// sfApiFetch swallows its failures and returns null, which would hide an outage.
function reportFailure() {
    const failure = new Error('Failed to fetch schools from sfapi');

    Sentry.captureException(failure);
}

// Null means the search did not run (network failure, throttling), so nothing
// can be concluded about whether the school exists.
async function fetchSchools(by: 'name' | 'domain', query: string): Promise<SchoolSuggestion[] | null> {
    const body: SFSchoolsResponse | null = await sfApiFetch(
        'schools',
        `?${by}=${encodeURIComponent(query)}`
    );

    if (body === null) {
        reportFailure();
        return null;
    }
    if (!body.schools) {
        return body.code === 404 ? [] : null;
    }
    return body.schools.map((school) => ({
        id: school.id,
        name: school.name,
        type: school.type,
        location: locationOf(school.country),
        place: placeOf(school),
        total_school_enrollment: enrollmentOf(school.total_school_enrollment) // eslint-disable-line camelcase
    }));
}

// sfapi matches any school whose name contains the query, so an untruncated
// answer to "rice" already holds the whole answer to "rice uni".
function findAnswer(answers: Answer[], query: string) {
    return answers.find(
        (a) => a.query === query || (!a.isTruncated && query.includes(a.query))
    );
}

function schoolsFrom(answer: Answer | undefined, query: string) {
    if (!answer || answer.query === query) {
        return answer?.schools ?? [];
    }
    return answer.schools.filter((s) => s.name.toLowerCase().includes(query));
}

function statusOf(
    {isSearchable, isAnswered, isFailed}: Record<'isSearchable' | 'isAnswered' | 'isFailed', boolean>
): SearchStatus {
    if (!isSearchable) {
        return 'idle';
    }
    if (isAnswered) {
        return 'ready';
    }
    return isFailed ? 'error' : 'loading';
}

function domainOf(email: string) {
    return (/@([^@\s]+\.[^@\s.]{2,})$/).exec(email.trim().toLowerCase())?.[1] ?? '';
}

const NO_SCHOOLS: SchoolSuggestion[] = [];

// The schools the visitor may belong to, going by their email address. Only the
// domain is sent. Too many to list is no help, so that counts as none.
export function useSchoolsForEmail(email: string) {
    const domain = domainOf(email);
    const [answer, setAnswer] = useState({domain: '', schools: NO_SCHOOLS});

    useEffect(() => {
        if (!domain) {
            return undefined;
        }
        let isCurrent = true;
        const timer = window.setTimeout(async () => {
            const schools = await fetchSchools('domain', domain) ?? NO_SCHOOLS;

            if (isCurrent) {
                setAnswer({domain, schools: schools.length < SFAPI_RESULT_LIMIT ? schools : NO_SCHOOLS});
            }
        }, EMAIL_DEBOUNCE_MS);

        return () => {
            isCurrent = false;
            window.clearTimeout(timer);
        };
    }, [domain]);

    return answer.domain === domain ? answer.schools : NO_SCHOOLS;
}

export default function useMatchingSchools(value: string) {
    const query = value.trim().toLowerCase();
    const isSearchable = query.length >= MINIMUM_QUERY_LENGTH;
    const [answers, setAnswers] = useState<Answer[]>([]);
    const [failedQuery, setFailedQuery] = useState<string | null>(null);
    const answer = useMemo(() => findAnswer(answers, query), [answers, query]);
    const needsFetch = isSearchable && !answer;

    useEffect(() => {
        setFailedQuery(null);
        if (!needsFetch) {
            return undefined;
        }
        let isCurrent = true;
        const timer = window.setTimeout(async () => {
            const schools = await fetchSchools('name', query);

            if (schools) {
                const isTruncated = schools.length >= SFAPI_RESULT_LIMIT;

                setAnswers((previous) => [{query, schools, isTruncated}, ...previous]);
            } else if (isCurrent) {
                setFailedQuery(query);
            }
        }, DEBOUNCE_MS);

        return () => {
            isCurrent = false;
            window.clearTimeout(timer);
        };
    }, [query, needsFetch]);

    // While a search runs, keep showing what earlier answers already matched.
    const schools = useMemo(
        () =>
            isSearchable
                ? schoolsFrom(answer ?? answers.find((a) => query.includes(a.query)), query)
                : [],
        [isSearchable, answer, answers, query]
    );

    return {
        schools,
        status: statusOf({
            isSearchable,
            isAnswered: Boolean(answer),
            isFailed: failedQuery === query
        }),
        isTruncated: Boolean(answer?.isTruncated)
    };
}
