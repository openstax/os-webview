// Condition slugs answered by the adoption or interest form itself
import type {SalesforceBook} from './books';

const K12 = 'level:k12';
const HIGHER_ED = 'level:higher_ed';
const ASSIGNABLE = 'book:assignable';
const SLUGS = [HIGHER_ED, K12, ASSIGNABLE];

const levelByPosition = new Map([
    ['K12', K12],
    ['Home School Teacher', K12],
    ['Higher Education', HIGHER_ED]
]);

// The CMS role's `level`
const levelByRole = new Map([
    ['k12', K12],
    ['higher_ed', HIGHER_ED]
]);

// The school field's values, then the ones Accounts uses
const levelBySchoolType = new Map([
    ['High School', K12],
    ['K-12 School', K12],
    ['Home School', K12],
    ['high_school', K12],
    ['k12_school', K12],
    ['home_school', K12],
    ['College/University (4)', HIGHER_ED],
    ['Technical/Community College (2)', HIGHER_ED],
    ['Career School/For-Profit (2)', HIGHER_ED],
    ['college', HIGHER_ED]
]);

// A CMS role's `level` for a school type, when the school settles it
export function levelForSchoolType(schoolType: string | undefined) {
    return levelBySchoolType.get(schoolType ?? '')?.replace('level:', '');
}

export function formConditions(form: HTMLFormElement, books: SalesforceBook[], roleLevel = '') {
    const data = new FormData(form);
    // Many roles are generic ("Instructor"), so the school decides for those
    const level = levelByRole.get(roleLevel) ??
        levelByPosition.get(data.get('position') as string) ??
        levelBySchoolType.get(data.get('school_type') as string);
    const assignable = books.some((book) => book.assignable) ? ASSIGNABLE : undefined;

    return [level, assignable].filter((slug): slug is string => Boolean(slug));
}

// The same answers, as analytics event properties. Nothing personal belongs here.
export function submissionProperties(conditions: string[], role: string, signedIn: boolean) {
    return {
        level: ['k12', 'higher_ed'].find((level) => conditions.includes(`level:${level}`)) ?? 'unknown',
        'assignable_book': conditions.includes(ASSIGNABLE),
        role,
        'signed_in': signedIn
    };
}

// sfapi also reports a level, from the school on file. An answer on the form is more
// specific, so it replaces that one.
export function withAnswers(audience: string[] | undefined, answered: string[]) {
    const isLevel = (slug: string) => slug.startsWith('level:');
    const known = answered.some(isLevel) ? audience?.filter((slug) => !isLevel(slug)) : audience;

    return [...(known ?? []), ...answered];
}

// Router state is writable by anyone with a console, so it may only claim form slugs
export function formConditionsFromState(state: unknown) {
    const conditions = (state as {conditions?: unknown} | null)?.conditions;

    return Array.isArray(conditions) ? SLUGS.filter((slug) => conditions.includes(slug)) : [];
}
