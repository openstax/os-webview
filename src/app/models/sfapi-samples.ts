// Made-up sfapi responses for `script/dev`, because sfapi's CORS rules refuse localhost.
// Shaped like sfapi's api/schemas.py; models/sfapi.ts loads this only in development builds.
/* eslint-disable camelcase */
import {currentBaseYear} from '~/helpers/school-year';
import type {Personalization} from './personalization';

const schools = [
    {
        id: 'sample-school-1',
        name: 'Sample State University',
        type: 'College/University (4)',
        country: 'United States',
        state: 'Texas',
        city: 'Houston',
        total_school_enrollment: 24000
    },
    {
        id: 'sample-school-2',
        name: 'Sample Community College',
        type: 'Technical/Community College (2)',
        country: 'United States',
        state: 'Ohio',
        city: 'Dayton',
        total_school_enrollment: null
    },
    {
        id: 'sample-school-3',
        name: 'Sample High School',
        type: 'High School',
        country: 'Canada',
        state: null,
        city: 'Toronto',
        total_school_enrollment: 900
    }
];

// An instructor who is due to renew, so the renewal popup shows
function personalization(): Personalization {
    const base_year = currentBaseYear();

    return {
        v: 1,
        logged_in: true,
        audience: 'instructor',
        segments: ['adopter:confirmed', 'adopter:renewal_due', 'role:instructor'],
        first_name: 'Sample',
        school: {
            id: schools[0].id,
            name: schools[0].name,
            type: schools[0].type,
            assignable_stage: null
        },
        adoption: {
            state: 'renewal_due',
            base_year,
            last_confirmed_base_year: base_year - 1,
            books: ['Biology', 'Psychology']
        },
        assignable: {
            user: false,
            school_integrated: false,
            school_integration_possible: true
        },
        generated_at: new Date().toISOString()
    };
}

function renewalStatus() {
    const base_year = currentBaseYear();

    return {
        eligible: true,
        base_year,
        prior_base_year: base_year - 1,
        books: [
            {name: 'Biology', official_name: 'Biology', students: 120, languages: ['English']},
            {name: 'Psychology', official_name: 'Psychology', students: 45, languages: ['English']}
        ],
        reason: 'confirmed_prior_not_current'
    };
}

const schoolsByDomain: Record<string, typeof schools> = {
    'state.example.edu': [schools[0]],
    'district.example.edu': [schools[1], schools[2]]
};

function matchingSchools(query: URLSearchParams) {
    const domain = query.get('domain');
    const name = (query.get('name') ?? '').toLowerCase();
    const matches = domain
        ? schoolsByDomain[domain] ?? []
        : schools.filter((s) => s.name.toLowerCase().includes(name));

    return matches.length > 0
        ? {schools: matches}
        : {code: 404, detail: 'No schools found.'};
}

function bookImpact(query: URLSearchParams) {
    return {
        books: [{name: query.get('name'), adoptions: 1200, students: 60000, savings: 4800000}]
    };
}

const responses: Record<string, (query: URLSearchParams) => object> = {
    personalization,
    'adoptions/renewal-status': renewalStatus,
    schools: matchingSchools,
    'impact/books': bookImpact
};

export default function sampleResponse(pathAndQuery: string) {
    const [path, query] = pathAndQuery.split('?');

    if (!(path in responses)) {
        console.warn(`No sample sfapi response for ${path}: add one to models/sfapi-samples.ts`);
        return null;
    }
    return responses[path](new URLSearchParams(query));
}
