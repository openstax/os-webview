import React from 'react';
import useMatchingSchools, {type SchoolSuggestion, type SearchStatus} from '~/models/use-school-suggestion-list';

function sameName(a: string, b: string) {
    return a.trim().toLowerCase() === b.trim().toLowerCase();
}

// Until the search is done, another school with the same name may still turn up
function resolve(
    {schools, status}: {schools: SchoolSuggestion[]; status: SearchStatus},
    {known, isDeclared, name}: {known: SchoolSuggestion | null; isDeclared: boolean; name: string}
) {
    const isSearchedFor = status === 'ready' && !known && !isDeclared;
    const matches = isSearchedFor ? schools.filter((s) => sameName(s.name, name)) : [];

    return {
        selectedSchool: matches.length === 1 ? matches[0] : known,
        isAmbiguous: matches.length > 1
    };
}

function classify({
    value, isKnown, isFinished, status
}: {
    value: string;
    isKnown: boolean;
    isFinished: boolean;
    status: SearchStatus;
}) {
    const isUnknown = value !== '' && !isKnown;
    const isSettled = isFinished && status !== 'loading' && value.trim() !== '';

    return {isUnlisted: isUnknown && isSettled, isUnresolved: isUnknown && !isSettled};
}

// `suggested` is offered while the visitor has typed nothing. A lone suggestion fills
// the field in, until they change it.
function useSuggestions(suggested: SchoolSuggestion[], initialValue: string, query: string) {
    const [isTouched, setIsTouched] = React.useState(initialValue !== '');
    const touch = React.useCallback(() => setIsTouched(true), []);
    const prefilled = !isTouched && suggested.length === 1 ? suggested[0] : null;

    return {
        touch,
        isPrefilled: prefilled !== null,
        orPrefilled: (value: string, picked: SchoolSuggestion | null) => prefilled
            ? {value: prefilled.name, known: prefilled}
            : {value, known: picked},
        offer: query === '' && suggested.length > 0
            ? {schools: suggested, status: 'ready' as const, isTruncated: false}
            : null
    };
}

const NONE: SchoolSuggestion[] = [];

/**
 * State of a school name field. The name is one of:
 * - selected: it is a school we know, picked from the list or typed exactly
 * - unlisted: the visitor said so, or finished with the field and it matches no school
 * - unresolved: still being typed or searched for, or shared by several schools
 */
export default function useSchoolField(initialValue = '', suggested = NONE) {
    const [typedValue, setValue] = React.useState(initialValue);
    // Stays as typed when a school is picked, so the list can be reopened to pick another
    const [query, setQuery] = React.useState(initialValue);
    const [picked, setPicked] = React.useState<SchoolSuggestion | null>(null);
    const [isDeclared, setIsDeclared] = React.useState(false);
    const [isCommitted, setIsCommitted] = React.useState(true);
    const {touch, isPrefilled, orPrefilled, offer} = useSuggestions(suggested, initialValue, query);
    const {value, known} = orPrefilled(typedValue, picked);
    const search = useMatchingSchools(query);
    const list = offer ?? search;
    const {selectedSchool, isAmbiguous} = resolve(list, {known, isDeclared, name: value});

    const changeValue = React.useCallback((newValue: string) => {
        setValue(newValue);
        setQuery(newValue);
        setPicked(null);
        setIsDeclared(false);
        setIsCommitted(false);
        touch();
    }, [touch]);
    const choose = React.useCallback((school: SchoolSuggestion) => {
        setValue(school.name);
        setPicked(school);
        setIsDeclared(false);
        setIsCommitted(true);
        touch();
    }, [touch]);
    const declareUnlisted = React.useCallback(() => {
        setPicked(null);
        setIsDeclared(true);
        setIsCommitted(true);
    }, []);
    const commit = React.useCallback(() => setIsCommitted(true), []);

    return {
        value, changeValue, choose, declareUnlisted, commit,
        ...list, selectedSchool, isAmbiguous, isPrefilled, isOffering: offer !== null,
        ...classify({
            value,
            isKnown: Boolean(selectedSchool),
            isFinished: isCommitted && !isAmbiguous,
            status: list.status
        })
    };
}

export type SchoolField = ReturnType<typeof useSchoolField>;
