import React from 'react';
import {render, screen} from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import RoleSelector, {RoleDropdown} from '~/components/role-selector/role-selector';
import MR from '~/../../test/helpers/future-memory-router';
import {LanguageContextProvider} from '~/contexts/language';

const user = userEvent.setup();

function Component() {
    return (
        <LanguageContextProvider>
            <MR>
                <RoleSelector value={{displayName: 'Student', salesforceName: 'Student'}} setValue={jest.fn()}>
                    <h1>Student stuff</h1>
                    <h1>Instructor stuff</h1>
                </RoleSelector>
            </MR>
        </LanguageContextProvider>
    );
}

describe('role-selector', () => {
    it('renders student content', async () => {
        render(<Component />);
        expect(
            (await screen.findByRole('heading', {level: 1})).textContent
        ).toBe('Student stuff');
    });
    it('does keyboard navigation through the list', async () => {
        render(<Component />);
        const activator = await screen.findByRole('combobox');

        await user.click(activator);

        // There are two listboxes, one for "Please select one" and the other for the options
        const listbox = screen.getAllByRole('listbox').pop() as HTMLElement;
        const options = screen.getAllByRole('option');

        expect(options).toHaveLength(8);
        listbox.focus();
        // The first character is to exercise the default case
        await user.keyboard('A{ArrowDown}{ArrowDown}');
        expect(options[1].getAttribute('aria-current')).toBe('true');
        await user.keyboard('{ArrowUp}');
        expect(options[0].getAttribute('aria-current')).toBe('true');
        expect(options[0].getAttribute('aria-selected')).toBe('false');
        await user.keyboard('{Enter}');
        expect(options[0].getAttribute('aria-selected')).toBe('true');
        listbox.focus();
        await user.keyboard('{Escape}');
        // Select by space
        listbox.focus();
        await user.keyboard('{ArrowDown} ');
        const i = options.findIndex(
            (o) => o.getAttribute('aria-selected') === 'true'
        );

        expect(i).toBe(1);
        // Select by mouse
        listbox.focus();
        // fireEvent.mouseEnter(options[1]);
        await user.click(options[1]);
        expect(options[1].getAttribute('aria-selected')).toBe('true');
    });
});

describe('role dropdown with a shared Salesforce name', () => {
    const roles = [
        {displayName: 'Higher Education Instructor', salesforceName: 'Instructor', level: 'higher_ed'},
        {displayName: 'K12 Teacher', salesforceName: 'Instructor', level: 'k12'}
    ];

    it('tells the roles apart and posts the Salesforce name', async () => {
        const setValue = jest.fn();

        render(
            <LanguageContextProvider>
                <RoleDropdown options={roles} setValue={setValue} name="role" />
            </LanguageContextProvider>
        );

        for (const role of [roles[1], roles[0], roles[1]]) {
            await user.click(screen.getByRole('combobox'));
            await user.click(screen.getByRole('option', {name: role.displayName, hidden: true}));
            expect(setValue).toHaveBeenLastCalledWith(role);
            expect(document.querySelector('.selected-item')?.textContent).toBe(role.displayName);
            expect(document.querySelector<HTMLSelectElement>('select[name="role"]')?.value).toBe('Instructor');
        }
    });
});
