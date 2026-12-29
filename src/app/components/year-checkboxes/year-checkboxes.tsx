import React from 'react';
import './year-checkboxes.scss';

const now = new Date();
const currentStartYear = now.getFullYear() - (now.getMonth() < 6 ? 1 : 0);
const academicYears = [-1, 0, 1].map((n) => (currentStartYear + n).toString());

export function useSelectedYears(initialYear?: string | null) {
    const [years, setYears] = React.useState<string[]>([
        initialYear && academicYears.includes(initialYear)
            ? initialYear
            : currentStartYear.toString()
    ]);
    const toggleYear = React.useCallback(
        (year: string) =>
            setYears((prev) =>
                prev.includes(year)
                    ? prev.filter((y) => y !== year)
                    : [...prev, year]
            ),
        []
    );

    return [years, toggleYear] as const;
}

export default function YearCheckboxes({
    selectedYears,
    toggleYear
}: {
    selectedYears: string[];
    toggleYear: (year: string) => void;
}) {
    return (
        <div
            className="year-checkboxes"
            role="group"
            aria-labelledby="year-checkboxes-label"
        >
            <span className="year-label" id="year-checkboxes-label">
                Which school year(s) are you reporting for?
            </span>
            <div className="year-options">
                {academicYears.map((year) => (
                    <label key={year} className="year-option">
                        <input
                            type="checkbox"
                            checked={selectedYears.includes(year)}
                            required={selectedYears.length === 0}
                            onChange={() => toggleYear(year)}
                        />
                        {`${year}\u2013${Number(year) + 1}`}
                    </label>
                ))}
            </div>
            <div className="year-error" role="alert">
                {selectedYears.length === 0 ? 'Please select at least one school year.' : null}
            </div>
        </div>
    );
}
