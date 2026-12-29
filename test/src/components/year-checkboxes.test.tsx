import React from 'react';
import {render, screen} from '@testing-library/preact';

// The date needs to be set before the import
jest.useFakeTimers().setSystemTime(new Date('2024-04-04'));
describe('year-checkboxes', () => {
    it('starts with 2 years back when before July', async () => {
        const {default: YearCheckboxes, useSelectedYears} = await import(
            '~/components/year-checkboxes/year-checkboxes'
        );

        function Component() {
            const [selectedYears, toggleYear] = useSelectedYears();

            return <YearCheckboxes selectedYears={selectedYears} toggleYear={toggleYear} />;
        }

        render(<Component />);
        const options = screen.getAllByRole<HTMLInputElement>('checkbox');

        expect(options[0].closest('label')?.textContent).toBe('2022\u20132023');
        expect(options.map((o) => o.checked)).toEqual([false, true, false]);
    });
});
