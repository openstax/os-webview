import React from 'react';
import {useLocation} from 'react-router-dom';

const APRIL = 3;
const JULY = 6;

// School years start in July and are named by the year they start in
export function currentBaseYear(today = new Date()) {
    return today.getFullYear() - (today.getMonth() < JULY ? 1 : 0);
}

export function schoolYearLabel(baseYear: number) {
    return `${baseYear}\u2013${(baseYear + 1).toString().slice(-2)}`;
}

export type ReportYear = {
    baseYear: number;
    tense: 'past' | 'current' | 'next';
};

// From April to June people are planning the coming year, so ask about that one
export function reportYear(search: string, today = new Date()): ReportYear {
    const current = currentBaseYear(today);
    const month = today.getMonth();
    const requested = Number(new window.URLSearchParams(search).get('year'));
    const offered = [current - 1, current, current + 1];
    const planning = month >= APRIL && month < JULY;
    const baseYear = offered.includes(requested)
        ? requested
        : current + (planning ? 1 : 0);

    return {
        baseYear,
        tense: (['past', 'current', 'next'] as const)[offered.indexOf(baseYear)]
    };
}

export default function useReportYear() {
    const {search} = useLocation();

    return React.useMemo(() => reportYear(search), [search]);
}
