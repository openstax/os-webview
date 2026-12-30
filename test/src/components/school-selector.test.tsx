import React from 'react';
import {act, render, screen, waitFor, fireEvent} from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import SchoolSelector from '~/components/school-selector/school-selector';
import {LanguageContextProvider} from '~/contexts/language';
import * as SFAPI from '~/models/sfapi';

jest.mock('@sentry/react', () => ({captureException: jest.fn()}));
jest.mock('~/helpers/main-class-hooks', () => ({
    useMainSticky: () => jest.fn()
}));

const schools = [
    {id: '1', name: 'Rice High School', type: 'High School', country: 'United States', state: 'Texas', city: 'Altair'},
    {id: '2', name: 'Rice High School', type: 'K-12 School', country: 'United States', state: 'Texas', city: 'Rice'},
    {
        id: '3', name: 'Rice University', type: 'College/University (4)', country: 'United States',
        state: 'Texas', city: 'Houston', total_school_enrollment: 8000 // eslint-disable-line camelcase
    }
];
const notFound = /We don't have that school/;

async function searchSchools(_type: string, specifier = '') {
    const query = decodeURIComponent(specifier.replace('?name=', ''));
    const matches = schools.filter((s) => s.name.toLowerCase().includes(query));

    return matches.length ? {schools: matches} : {code: 404, detail: 'No schools found.'};
}

describe('school-selector', () => {
    const user = userEvent.setup();
    let sfApiFetch: jest.SpyInstance;

    beforeEach(() => {
        sfApiFetch = jest.spyOn(SFAPI, 'default').mockImplementation(searchSchools);
    });
    afterEach(() => jest.restoreAllMocks());

    function renderSelector(initialValue?: string, onKeyDown?: () => void, onSubmit?: () => void) {
        render(
            <LanguageContextProvider>
                <div onKeyDown={onKeyDown}>
                    <form onSubmit={onSubmit}>
                        <SchoolSelector initialValue={initialValue} />
                        <button>after</button>
                    </form>
                </div>
            </LanguageContextProvider>
        );
        return screen.getByRole<HTMLInputElement>('combobox', {name: 'School name'});
    }
    function hiddenValue(name: string) {
        return document.querySelector<HTMLInputElement>(`input[type="hidden"][name="${name}"]`)?.value;
    }

    it('says it is searching, and never asks for details, while the visitor types', async () => {
        const input = renderSelector();

        await user.type(input, 'Zzzz');
        expect(screen.getByRole('status')).toHaveTextContent('Searching for schools');
        expect(screen.queryByText(notFound)).toBeNull();
        await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('No matching schools found'));
        expect(screen.queryByText(notFound)).toBeNull();
        expect(input.validationMessage).toBeTruthy();
    });

    it('tells same-named schools apart and submits the one that was clicked', async () => {
        const input = renderSelector();

        await user.type(input, 'rice');
        await user.click(await screen.findByRole('option', {name: /Rice High School.*Rice, Texas/}));
        expect(input.value).toBe('Rice High School');
        expect(hiddenValue('school_type')).toBe('K-12 School');
        expect(screen.queryByRole('option')).toBeNull();
        expect(screen.queryByText(notFound)).toBeNull();
        expect(input.validity.valid).toBe(true);
    });

    it('asks for more of the name when there are too many matches to list', async () => {
        const many = Array.from({length: 50}, (_, i) => ({...schools[2], id: `${i}`, name: `Rice ${i}`}));

        sfApiFetch.mockResolvedValue({schools: many});
        await user.type(renderSelector(), 'rice');
        await screen.findByRole('option', {name: /Rice 49/});
        expect(screen.getByRole('status')).toHaveTextContent('Keep typing to narrow the list');
    });

    it('selects with the keyboard', async () => {
        const input = renderSelector();

        await user.type(input, 'rice');
        await screen.findByRole('option', {name: /University/});
        await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
        expect(input.getAttribute('aria-activedescendant')).toBe(
            screen.getByRole('option', {name: /University/}).id
        );
        await user.keyboard('{Enter}');
        expect(input.value).toBe('Rice University');
        expect(hiddenValue('school_total_enrollment')).toBe('8000');
        expect(hiddenValue('school_location')).toBe('Domestic');
    });

    it('selects an exactly typed name when the visitor leaves the field', async () => {
        const input = renderSelector();

        await user.type(input, 'rice university');
        await screen.findByRole('option', {name: /University.*Houston/});
        await user.tab();
        expect(hiddenValue('school_type')).toBe('College/University (4)');
        expect(screen.queryByRole('option')).toBeNull();
        expect(screen.queryByText(notFound)).toBeNull();
    });

    it('asks for details once the visitor uses an unlisted name, and stops when they pick a school', async () => {
        const input = renderSelector();

        await user.type(input, 'My School');
        await user.click(await screen.findByRole('option', {name: /Use “My School”/}));
        await screen.findByText(notFound);
        expect(input.validity.valid).toBe(true);

        await user.clear(input);
        await user.type(input, 'rice');
        expect(screen.queryByText(notFound)).toBeNull();
        await user.click(await screen.findByRole('option', {name: /University/}));
        expect(screen.queryByText(notFound)).toBeNull();
    });

    it('waits for the search before asking a visitor who left early', async () => {
        const input = renderSelector();

        await user.type(input, 'My School');
        await user.tab();
        expect(screen.queryByText(notFound)).toBeNull();
        expect(input.validationMessage).toMatch(/Searching/);
        await screen.findByText(notFound);
    });

    it('asks about names too short to search for', async () => {
        const input = renderSelector();

        await user.type(input, 'UT');
        expect(screen.getByRole('status')).toHaveTextContent('Type at least 3 letters');
        await user.tab();
        await screen.findByText(notFound);
        expect(sfApiFetch).not.toHaveBeenCalled();
    });

    it('does not claim a school is missing when the search failed', async () => {
        sfApiFetch.mockResolvedValue(null);
        const input = renderSelector();

        await user.type(input, 'Rice');
        await user.tab();
        await screen.findByText(/School search isn't working right now. Please/);
        expect(screen.queryByText(notFound)).toBeNull();
    });

    it('recognizes the school from the profile', async () => {
        renderSelector('Rice University');
        await waitFor(() => expect(hiddenValue('school_type')).toBe('College/University (4)'));
        expect(screen.queryByRole('option')).toBeNull();
    });

    it('closes on Escape without letting a surrounding dialog see it, and reopens on ArrowDown', async () => {
        const onKeyDown = jest.fn();
        const input = renderSelector('', onKeyDown);

        await user.type(input, 'rice');
        await screen.findByRole('option', {name: /University/});
        onKeyDown.mockClear();
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('option')).toBeNull();
        expect(onKeyDown).not.toHaveBeenCalled();
        await user.keyboard('{ArrowDown}');
        await screen.findByRole('option', {name: /University/});
    });

    it('makes the visitor choose when several schools have the name they typed', async () => {
        const input = renderSelector();

        await user.type(input, 'rice high school');
        await screen.findByRole('option', {name: /Altair/});
        await user.keyboard('{Enter}');
        await screen.findByRole('option', {name: /Altair/});
        await user.tab();
        expect(input.validationMessage).toMatch(/Choose your school/);
        expect(hiddenValue('school_type')).toBeFalsy();
        expect(screen.queryByText(notFound)).toBeNull();

        await user.click(input);
        await user.keyboard('{ArrowDown}');
        await user.click(await screen.findByRole('option', {name: /Rice High School.*Rice, Texas/}));
        expect(hiddenValue('school_type')).toBe('K-12 School');
        expect(input.validity.valid).toBe(true);
    });

    it('believes a visitor who says their school is not the listed one of the same name', async () => {
        const input = renderSelector();

        await user.type(input, 'Rice University');
        await user.click(await screen.findByRole('option', {name: /Use “Rice University”/}));
        await screen.findByText(notFound);
        expect(input.validity.valid).toBe(true);

        await user.type(input, '{Backspace}y');
        await waitFor(() => expect(hiddenValue('school_type')).toBe('College/University (4)'));
        expect(screen.queryByText(notFound)).toBeNull();
    });

    it('reopens the same list after a pick, without searching again', async () => {
        const input = renderSelector();

        await user.type(input, 'rice');
        await user.click(await screen.findByRole('option', {name: /Altair/}));
        await user.click(input);
        await user.keyboard('{ArrowDown}');
        expect(hiddenValue('school_type')).toBe('High School');
        await user.click(await screen.findByRole('option', {name: /University/}));
        expect(input.value).toBe('Rice University');
        expect(hiddenValue('school_type')).toBe('College/University (4)');
        expect(sfApiFetch).toHaveBeenCalledTimes(1);
    });

    it('finishes an unlisted name on Enter instead of submitting', async () => {
        const onSubmit = jest.fn((e?: Event) => e?.preventDefault());
        const input = renderSelector('', undefined, onSubmit as () => void);

        await user.type(input, 'My School');
        await screen.findByRole('option', {name: /Use “My School”/});
        await user.keyboard('{Enter}');
        expect(onSubmit).not.toHaveBeenCalled();
        await screen.findByText(notFound);
    });

    describe('with an email address', () => {
        function renderWithEmail(email: string, found: object[], initialValue?: string) {
            sfApiFetch.mockImplementation(async (type: string, specifier: string) =>
                specifier.startsWith('?domain=') ? {schools: found} : searchSchools(type, specifier)
            );
            const ui = (address: string) => (
                <LanguageContextProvider>
                    <SchoolSelector initialValue={initialValue} email={address} />
                </LanguageContextProvider>
            );
            const {rerender} = render(ui(email));

            return {
                input: screen.getByRole<HTMLInputElement>('combobox', {name: 'School name'}),
                changeEmail: (address: string) => rerender(ui(address))
            };
        }
        const prefilled = /We found this from your email/;

        it('fills in the only school at that domain, and sends no more than the domain', async () => {
            const {input} = renderWithEmail('Pat@Rice.edu ', [schools[2]]);

            await waitFor(() => expect(input.value).toBe('Rice University'));
            screen.getByText(prefilled);
            expect(hiddenValue('school_type')).toBe('College/University (4)');
            expect(input.validity.valid).toBe(true);
            expect(sfApiFetch.mock.calls).toEqual([['schools', '?domain=rice.edu']]);
        });

        it('lets the visitor replace the school it filled in', async () => {
            const {input} = renderWithEmail('pat@rice.edu', [schools[2]]);

            await waitFor(() => expect(input.value).toBe('Rice University'));
            await user.clear(input);
            expect(input.value).toBe('');
            expect(hiddenValue('school_type')).toBeUndefined();
            expect(screen.queryByText(prefilled)).toBeNull();
            await user.type(input, 'rice high');
            await user.click(await screen.findByRole('option', {name: /Altair/}));
            expect(hiddenValue('school_type')).toBe('High School');
        });

        it('takes the school back out when the email changes to one it does not know', async () => {
            const {input, changeEmail} = renderWithEmail('pat@rice.edu', [schools[2]]);

            await waitFor(() => expect(input.value).toBe('Rice University'));
            changeEmail('pat@');
            await waitFor(() => expect(input.value).toBe(''));
        });

        it('ignores an answer about an email that has since changed', async () => {
            let answer: (response: object) => void = jest.fn();
            const {input, changeEmail} = renderWithEmail('pat@rice.edu', []);

            sfApiFetch.mockImplementation(() => new Promise((resolve) => {
                answer = resolve;
            }));
            await waitFor(() => expect(sfApiFetch).toHaveBeenCalled());
            changeEmail('pat@');
            await act(async () => answer({schools: [schools[2]]}));
            changeEmail('pat@rice.edu');
            expect(input.value).toBe('');
        });

        it('offers several schools on focus, without choosing for the visitor', async () => {
            const {input} = renderWithEmail('pat@rice.edu', schools);

            await waitFor(() => expect(sfApiFetch).toHaveBeenCalled());
            await user.click(document.body);
            expect(input.value).toBe('');
            await user.click(input);
            await screen.findByRole('option', {name: /University/});
            expect(screen.getByRole('status')).toHaveTextContent('Schools that match your email');
            expect(screen.queryByRole('option', {name: /Not in the list/})).toBeNull();
            await user.click(screen.getByRole('option', {name: /University/}));
            expect(input.value).toBe('Rice University');
            expect(screen.queryByText(prefilled)).toBeNull();
        });

        it('never touches a name that is already there', async () => {
            const {input} = renderWithEmail('pat@rice.edu', [schools[2]], 'Rice High School');

            await waitFor(() => expect(sfApiFetch).toHaveBeenCalledWith('schools', '?name=rice%20high%20school'));
            expect(sfApiFetch).not.toHaveBeenCalledWith('schools', '?domain=rice.edu');
            expect(input.value).toBe('Rice High School');
        });

        it.each([
            ['the lookup fails', null],
            ['there are too many to list', {schools: Array.from({length: 50}, () => schools[2])}]
        ])('stays out of the way when %s', async (_, response) => {
            const {input} = renderWithEmail('pat@rice.edu', []);

            sfApiFetch.mockResolvedValue(response);
            await waitFor(() => expect(sfApiFetch).toHaveBeenCalled());
            await user.click(input);
            expect(input.value).toBe('');
            expect(screen.queryByRole('option')).toBeNull();
        });
    });

    it('does not treat switching windows as leaving the field', async () => {
        const input = renderSelector();

        await user.type(input, 'My School');
        await screen.findByRole('option', {name: /Use “My School”/});
        fireEvent(input, new FocusEvent('focusout', {bubbles: true}));
        screen.getByRole('option', {name: /Use “My School”/});
        expect(screen.queryByText(notFound)).toBeNull();
    });
});
