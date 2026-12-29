import React from 'react';
import {render, screen} from '@testing-library/preact';

// The date needs to be set before the import
// time zone fudge factor of about a day
jest.useFakeTimers().setSystemTime(new Date('2024-07-02'));
describe('year-checkboxes', () => {
    it('starts with 1 year back when after June', async () => {
        const {default: YearCheckboxes, useSelectedYears} = await import(
            '~/components/year-checkboxes/year-checkboxes'
        );

        function Component() {
            const [selectedYears, toggleYear] = useSelectedYears();

            return <YearCheckboxes selectedYears={selectedYears} toggleYear={toggleYear} />;
        }

        render(<Component />);
        const options = screen.getAllByRole<HTMLInputElement>('checkbox');

        expect(options[0].closest('label')?.textContent).toBe('2023\u20132024');
        expect(options.map((o) => o.checked)).toEqual([false, true, false]);
    });
});
