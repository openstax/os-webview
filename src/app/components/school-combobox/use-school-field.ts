import React from 'react';
import useMatchingSchools, {type SchoolSuggestion, type SearchStatus} from '~/models/use-school-suggestion-list';

function sameName(a: string, b: string) {
    return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function findByName(schools: SchoolSuggestion[], name: string) {
    return schools.find((s) => sameName(s.name, name)) ?? null;
}

function classify({
    value, isKnown, isCommitted, status
}: {
    value: string;
    isKnown: boolean;
    isCommitted: boolean;
    status: SearchStatus;
}) {
    const isUnknown = value !== '' && !isKnown;
    const isSettled = isCommitted && status !== 'loading' && value.trim() !== '';

    return {isUnlisted: isUnknown && isSettled, isUnresolved: isUnknown && !isSettled};
}

/**
 * State of a school name field. The name is one of:
 * - selected: it is a school we know, picked from the list or typed exactly
 * - unlisted: the visitor finished with the field and it matches no school
 * - unresolved: still being typed or searched for
 */
export default function useSchoolField(initialValue = '') {
    const [value, setValue] = React.useState(initialValue);
    const [picked, setPicked] = React.useState<SchoolSuggestion | null>(null);
    const [isCommitted, setIsCommitted] = React.useState(true);
    const {schools, status, isTruncated} = useMatchingSchools(picked ? '' : value);
    const selectedSchool = picked ?? findByName(schools, value);

    const changeValue = React.useCallback((newValue: string) => {
        setValue(newValue);
        setPicked(null);
        setIsCommitted(false);
    }, []);
    const choose = React.useCallback((school: SchoolSuggestion) => {
        setValue(school.name);
        setPicked(school);
        setIsCommitted(true);
    }, []);
    const commit = React.useCallback(() => setIsCommitted(true), []);

    return {
        value, changeValue, choose, commit,
        schools, status, isTruncated, selectedSchool,
        ...classify({value, isKnown: Boolean(selectedSchool), isCommitted, status})
    };
}

export type SchoolField = ReturnType<typeof useSchoolField>;
