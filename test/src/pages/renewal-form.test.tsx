import React from 'react';
import {fireEvent, render, screen} from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import ShellContextProvider from '../../helpers/shell-context';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import RenewalForm from '~/pages/renewal-form/renewal-form';
import * as UUC from '~/contexts/user';
import * as UA from '~/models/renewals';
import userModel from '../data/userModel';
import userStatus from '../data/userStatus';
import allBooks from '../data/sf-all-books';
import * as SFBC from '~/components/multiselect/book-tags/sf-book-context';

const mockNavigate = jest.fn();
// option necessary when using fake timers
const user = userEvent.setup({advanceTimers: jest.advanceTimersByTime});

const userContextDefault = {
    userModel,
    userStatus
};

jest.mock('react-router-dom', () => ({
    ...jest.requireActual('react-router-dom'),
    useNavigate: () => mockNavigate
}));

jest.useFakeTimers();
describe('renewal-form', () => {
    function Component({path = '/'}) {
        return (
            <ShellContextProvider>
                <MemoryRouter initialEntries={[path]}>
                    <RenewalForm />
                </MemoryRouter>
            </ShellContextProvider>
        );
    }
    beforeAll(() => {
        console.debug = jest.fn();
    });
    afterEach(() => {
        jest.clearAllMocks();
    });
    it('requires login', () => {
        jest.spyOn(UUC, 'default').mockReturnValue({
            // @ts-expect-error missing properties
            userStatus: {}
        });
        render(<Component />);

        screen.getByText('You need to be logged in', {exact: false});
        const saveError = console.error;

        console.error = jest.fn();
        jest.runAllTimers();
        expect(console.error).toHaveBeenCalled();
        console.error = saveError;
    });
    it('shows form when uuid received', () => {
        // @ts-expect-error missing properties
        jest.spyOn(UUC, 'default').mockReturnValue(userContextDefault);
        render(<Component />);
        screen.getByRole('button');
    });
    it('shows a pending school change without posting it', () => {
        // @ts-expect-error missing properties
        jest.spyOn(UUC, 'default').mockReturnValue({
            userModel,
            userStatus: {...userStatus, school: 'Test University', requestedSchool: 'Texas Tech'}
        });
        render(<Component />);

        screen.getByText('Texas Tech');
        expect(document.querySelector<HTMLInputElement>('[name="school"]')?.value).toBe('Test University');
    });
    it('initializes with existing adoptions', async () => {
        // @ts-expect-error missing properties
        jest.spyOn(UUC, 'default').mockReturnValue(userContextDefault);
        jest.spyOn(UA, 'default').mockReturnValue({
            Books: [{name: 'Biology', students: 12}]
        });
        render(<Component path="/?returnTo=some-page" />);
        screen.getByText('What books are you using?');

        const input = await screen.findByRole('spinbutton');

        await user.type(input, '{selectall}10');
        expect(
            document.querySelector<HTMLInputElement>('[name="success_location"')
                ?.value
        ).toBe('some-page');

        // Filter results
        const filterInput = screen.getByRole('textbox');

        await user.click(filterInput);
        await user.type(filterInput, 'mat');

        expect(screen.getAllByRole('option')).toHaveLength(12);

        // Remove an adoption
        const remove = screen.getByRole('button', {name: 'remove'});

        await user.click(remove);
        expect(screen.queryByRole('spinbutton')).toBeNull();

        // Operate BookOption by key
        const options = screen.getAllByRole('option');

        expect(options).toHaveLength(12);
        // Selects Spanish Calculus
        const myOption = options[1];

        myOption.focus();
        // Select book
        fireEvent.keyDown(myOption, {key: ' '});
        // Deselect book
        fireEvent.keyDown(myOption, {key: ' '});
        // Toggle book section
        fireEvent.keyDown(myOption, {key: 'Escape'});
    });
    describe('editions used last year', () => {
        async function submittedBooks(Books: UA.Adoption['Books']) {
            // @ts-expect-error missing properties
            jest.spyOn(UUC, 'default').mockReturnValue(userContextDefault);
            jest.spyOn(UA, 'default').mockReturnValue({Books});
            render(<Component />);
            await screen.findAllByRole('spinbutton');
            const json = document.querySelector<HTMLInputElement>('[name="adoption_json"]')!.value;

            return JSON.parse(json).Books.map(
                ({name, language, students}: Record<string, unknown>) => [name, language, students]
            );
        }

        it('selects the Spanish edition', async () => {
            expect(await submittedBooks([
                {name: 'Precalc', students: 30, languages: ['Spanish']},
                {name: 'Biology', students: 12, languages: ['English']}
            ])).toEqual([['Precalc', 'Spanish', 30], ['Biology', 'English', 12]]);
        });
        it('selects both editions when both were used', async () => {
            const books = await submittedBooks([
                {name: 'Precalc', students: 30, languages: ['English', 'Spanish']}
            ]);

            expect(books).toHaveLength(2);
            expect(books).toEqual(expect.arrayContaining([
                ['Precalc', 'English', 30], ['Precalc', 'Spanish', 30]
            ]));
        });
        it('keeps every book used last year, even past the selection limit', async () => {
            const others = ['Biology', 'AP Bio', 'Algebra and Trigonometry', 'Calculus'];

            expect(await submittedBooks([
                {name: 'Precalc', students: 30, languages: ['English', 'Spanish']},
                ...others.map((name) => ({name, students: 12, languages: ['English']}))
            ])).toEqual([
                ['Precalc', 'English', 30],
                ['Precalc', 'Spanish', 30],
                ...others.map((name) => [name, 'English', 12])
            ]);
        });
        it('selects the English edition when the one used is not listed', async () => {
            expect(await submittedBooks([
                {name: 'Biology', students: 12, languages: ['Polish']}
            ])).toEqual([['Biology', 'English', 12]]);
        });
        it('skips a book that is no longer listed', async () => {
            expect(await submittedBooks([
                {name: 'Gone', students: 5},
                {name: 'Biology', students: 12}
            ])).toEqual([['Biology', 'English', 12]]);
        });
    });
    describe('school years', () => {
        const now = new Date();
        const thisYear = now.getFullYear() - (now.getMonth() < 6 ? 1 : 0);
        const option = (year: number) =>
            screen.getByRole<HTMLInputElement>('checkbox', {name: `${year}\u2013${year + 1}`});
        const reported = () =>
            JSON.parse(
                document.querySelector<HTMLInputElement>('[name="adoption_json"]')!.value
            ).Books.map(({name, baseYear}: Record<string, string>) => [name, baseYear]);

        async function renderForm(path?: string) {
            // @ts-expect-error missing properties
            jest.spyOn(UUC, 'default').mockReturnValue(userContextDefault);
            jest.spyOn(UA, 'default').mockReturnValue({
                Books: [{name: 'Biology', students: 12}, {name: 'Precalc', students: 30}]
            });
            render(<Component path={path} />);
            await screen.findAllByRole('spinbutton');
        }

        it('reports every book for each year checked', async () => {
            await renderForm();
            expect(reported()).toEqual([
                ['Biology', `${thisYear}`], ['Precalc', `${thisYear}`]
            ]);
            await user.click(option(thisYear - 1));
            expect(reported()).toEqual([
                ['Biology', `${thisYear}`], ['Precalc', `${thisYear}`],
                ['Biology', `${thisYear - 1}`], ['Precalc', `${thisYear - 1}`]
            ]);
        });
        it('starts with the year in the link', async () => {
            await renderForm(`/?year=${thisYear - 1}`);
            expect(option(thisYear - 1).checked).toBe(true);
            expect(option(thisYear).checked).toBe(false);
        });
        it('ignores a year that is not offered', async () => {
            await renderForm('/?year=1999');
            expect(option(thisYear).checked).toBe(true);
            expect(reported()[0][1]).toBe(`${thisYear}`);
        });
        it('needs at least one year', async () => {
            await renderForm();
            await user.click(option(thisYear));
            expect(option(thisYear).checkValidity()).toBe(false);
            await user.click(option(thisYear + 1));
            expect(option(thisYear).checkValidity()).toBe(true);
        });
    });
    it('handles missing adoptions', async () => {
        // @ts-expect-error missing properties
        jest.spyOn(UUC, 'default').mockReturnValue(userContextDefault);
        jest.spyOn(UA, 'default').mockReturnValue(undefined);
        const sfContext = {
            subjects: ['Business', 'Math'],
            allBooks,
            books: [],
            filter: '',
            setFilter: jest.fn()
        };

        jest.spyOn(SFBC, 'default').mockReturnValue(sfContext);
        render(<Component />);
        screen.getByText('...fetching adoption info...');
    });
});
