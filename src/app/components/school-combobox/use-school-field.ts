import React from 'react';
import useMatchingSchools, {type SchoolSuggestion, type SearchStatus} from '~/models/use-school-suggestion-list';

function sameName(a: string, b: string) {
    return a.trim().toLowerCase() === b.trim().toLowerCase();
}

// Until the search is done, another school with the same name may still turn up
function matchByName(schools: SchoolSuggestion[], status: SearchStatus, name: string) {
    const matches = status === 'ready' ? schools.filter((s) => sameName(s.name, name)) : [];

    return {
        onlyMatch: matches.length === 1 ? matches[0] : null,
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

/**
 * State of a school name field. The name is one of:
 * - selected: it is a school we know, picked from the list or typed exactly
 * - unlisted: the visitor said so, or finished with the field and it matches no school
 * - unresolved: still being typed or searched for, or shared by several schools
 */
export default function useSchoolField(initialValue = '') {
    const [value, setValue] = React.useState(initialValue);
    // Stays as typed when a school is picked, so the list can be reopened to pick another
    const [query, setQuery] = React.useState(initialValue);
    const [picked, setPicked] = React.useState<SchoolSuggestion | null>(null);
    const [isDeclared, setIsDeclared] = React.useState(false);
    const [isCommitted, setIsCommitted] = React.useState(true);
    const {schools, status, isTruncated} = useMatchingSchools(query);
    const {onlyMatch, isAmbiguous} = matchByName(picked || isDeclared ? [] : schools, status, value);
    const selectedSchool = picked ?? onlyMatch;

    const changeValue = React.useCallback((newValue: string) => {
        setValue(newValue);
        setQuery(newValue);
        setPicked(null);
        setIsDeclared(false);
        setIsCommitted(false);
    }, []);
    const choose = React.useCallback((school: SchoolSuggestion) => {
        setValue(school.name);
        setPicked(school);
        setIsDeclared(false);
        setIsCommitted(true);
    }, []);
    const declareUnlisted = React.useCallback(() => {
        setPicked(null);
        setIsDeclared(true);
        setIsCommitted(true);
    }, []);
    const commit = React.useCallback(() => setIsCommitted(true), []);

    return {
        value, changeValue, choose, declareUnlisted, commit,
        schools, status, isTruncated, selectedSchool, isAmbiguous,
        ...classify({value, isKnown: Boolean(selectedSchool), isFinished: isCommitted && !isAmbiguous, status})
    };
}

export type SchoolField = ReturnType<typeof useSchoolField>;
