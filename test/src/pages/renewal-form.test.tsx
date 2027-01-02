import React from 'react';
import {render, screen} from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import ShellContextProvider from '../../helpers/shell-context';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import RenewalForm from '~/pages/renewal-form/renewal-form';
import * as UUC from '~/contexts/user';
import * as UA from '~/models/renewals';
import userModel from '../data/userModel';
import userStatus from '../data/userStatus';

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

// The only Spanish edition in the test data that pairs with an English one is coming soon
jest.mock('~/models/books', () => {
    const actual = jest.requireActual('~/models/books');

    return {
        ...actual,
        fetchAllBooks: actual.fetchAllBooks.then((books: object[]) =>
            // eslint-disable-next-line camelcase
            books.map((book) => ({...book, book_state: 'live'}))
        )
    };
});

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
        screen.getByRole('button', {name: 'Submit'});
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
    it('posts the books, the return address and no more than once per click', async () => {
        // @ts-expect-error missing properties
        jest.spyOn(UUC, 'default').mockReturnValue(userContextDefault);
        jest.spyOn(UA, 'default').mockReturnValue({
            Books: [{name: 'Biology', students: 12}, {name: 'Precalc', students: 30}]
        });
        const submit = jest.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => undefined);
        const field = (name: string) =>
            document.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value;

        render(<Component path="/?from=popup&returnTo=some-page" />);
        await screen.findAllByRole('spinbutton');
        expect(field('success_location')).toBe('some-page');
        expect(field('subject_interest')).toBe('Biology;Precalc');
        await user.click(screen.getByRole('button', {name: 'Submit'}));
        expect(submit).toHaveBeenCalledTimes(1);
        submit.mockRestore();
    });
    it('does not submit without a book', async () => {
        // @ts-expect-error missing properties
        jest.spyOn(UUC, 'default').mockReturnValue(userContextDefault);
        jest.spyOn(UA, 'default').mockReturnValue({Books: []});
        const submit = jest.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => undefined);

        render(<Component />);
        await user.click(await screen.findByRole('button', {name: 'Submit'}));
        expect(submit).not.toHaveBeenCalled();
        submit.mockRestore();
    });
    it('submits when every book on file was dropped', async () => {
        // @ts-expect-error missing properties
        jest.spyOn(UUC, 'default').mockReturnValue(userContextDefault);
        jest.spyOn(UA, 'default').mockReturnValue({Books: [{name: 'Biology', students: 12}]});
        const submit = jest.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => undefined);

        render(<Component />);
        await user.click(await screen.findByRole('button', {name: /no longer use this book|using this book anymore/}));
        expect(screen.queryByText('Please select at least one book')).toBeNull();
        await user.click(screen.getByRole('button', {name: 'Submit'}));
        expect(submit).toHaveBeenCalledTimes(1);
        submit.mockRestore();
    });
    it('keeps a book when one of its two editions is dropped', async () => {
        // @ts-expect-error missing properties
        jest.spyOn(UUC, 'default').mockReturnValue(userContextDefault);
        jest.spyOn(UA, 'default').mockReturnValue({
            Books: [{name: 'Precalc', students: 30, languages: ['English', 'Spanish']}]
        });
        const names = () => JSON.parse(
            document.querySelector<HTMLInputElement>('[name="adoption_json"]')!.value
        ).Books.map(({language, howUsing}: Record<string, string>) => [language, howUsing]);

        render(<Component />);
        const [first] = await screen.findAllByRole('button', {name: /^Remove /});

        await user.click(first);
        expect(names()).toEqual([[expect.any(String), undefined]]);
        await user.click(screen.getByRole('button', {name: /^Remove /}));
        expect(names()).toEqual([[expect.any(String), 'Not using']]);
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
});
