import React from 'react';
import {render, screen, waitFor, within} from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import AdoptionQuestions from '~/components/adoption-questions/adoption-questions';
import useBookReport from '~/components/adoption-questions/use-book-report';
import {LanguageContextProvider} from '~/contexts/language';
import {currentBaseYear, schoolYearLabel} from '~/helpers/school-year';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import * as UC from '~/contexts/user';
import * as Renewals from '~/models/renewals';

const thisYear = currentBaseYear();
const usedBefore = {name: /I also used/};

function reported() {
    const json = document.querySelector<HTMLInputElement>('[name="adoption_json"]')!.value;

    return JSON.parse(json).Books.map(
        ({name, language, students, baseYear, howUsing}: Record<string, unknown>) =>
            [name, language, students, Number(baseYear), ...(howUsing === 'Not using' ? [howUsing] : [])]
    );
}

function Questions({askHowUsing}: {askHowUsing?: boolean}) {
    return <AdoptionQuestions report={useBookReport()} askHowUsing={askHowUsing} />;
}

function renderQuestions({year = thisYear, askHowUsing = false} = {}) {
    return render(
        <LanguageContextProvider>
            <MemoryRouter initialEntries={[`/renewal-form?year=${year}`]}>
                <Questions askHowUsing={askHowUsing} />
            </MemoryRouter>
        </LanguageContextProvider>
    );
}

describe('adoption-questions', () => {
    const user = userEvent.setup();
    let mockAdoptions: jest.SpyInstance;

    function loggedIn(adoptions?: Renewals.Adoption) {
        jest.spyOn(UC, 'default').mockReturnValue({uuid: '1234'} as ReturnType<typeof UC.default>);
        mockAdoptions.mockReturnValue(adoptions);
    }

    async function pick(search: string, name: string) {
        const searchbox = await screen.findByRole('searchbox');

        await user.clear(searchbox);
        await user.type(searchbox, search);
        await user.click((await screen.findAllByRole('checkbox', {name}))[0]);
    }

    beforeEach(() => {
        jest.spyOn(UC, 'default').mockReturnValue({} as ReturnType<typeof UC.default>);
        mockAdoptions = jest.spyOn(Renewals, 'default').mockReturnValue(undefined);
    });
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('selects every book used before and reports its count without edits', async () => {
        loggedIn({Books: [{name: 'Biology', students: 50}, {name: 'Precalc', students: 30}]});
        renderQuestions();
        await waitFor(() => expect(reported()).toEqual([
            ['Biology', 'English', 50, thisYear],
            ['Precalc', 'English', 30, thisYear]
        ]));
        expect(screen.getAllByText(/from your last report/)).toHaveLength(2);

        const [biology] = screen.getAllByRole<HTMLInputElement>('spinbutton');

        expect(biology.value).toBe('50');
        await user.clear(biology);
        expect(biology.validity.valid).toBe(false);
        await user.type(biology, '45');
        expect(reported()[0]).toEqual(['Biology', 'English', 45, thisYear]);
        expect(screen.getAllByText(/from your last report/)).toHaveLength(1);
    });
    it('shows a count that arrives after the book was picked', async () => {
        loggedIn();
        const {rerender} = renderQuestions();

        await pick('Biology', 'Biology 2e');
        expect(reported()).toEqual([['Biology', 'English', null, thisYear]]);
        mockAdoptions.mockReturnValue({Books: [{name: 'Biology', students: 1200}]});
        rerender(
            <LanguageContextProvider>
                <MemoryRouter initialEntries={[`/renewal-form?year=${thisYear}`]}>
                    <Questions />
                </MemoryRouter>
            </LanguageContextProvider>
        );
        await waitFor(() => expect(reported()).toEqual([['Biology', 'English', 1200, thisYear]]));
        const count = screen.getByRole<HTMLInputElement>('spinbutton');

        expect(count.value).toBe('1200');
        expect(count.validity.valid).toBe(true);
    });
    it.each([
        [thisYear - 1, 'How did you use this book?'],
        [thisYear, 'How are you using this book?'],
        [thisYear + 1, 'How do you plan to use this book?']
    ])('asks how the book is used in the tense of the year: %s', async (year, question) => {
        renderQuestions({year, askHowUsing: true});
        await pick('Biology', 'Biology 2e');
        expect(screen.getAllByText(question).length).toBeGreaterThan(0);
    });
    it('keeps a removed book removed', async () => {
        loggedIn({Books: [{name: 'Biology', students: 50}, {name: 'Precalc', students: 30}]});
        renderQuestions();
        await user.click(await screen.findByRole('button', {name: /Remove Biology/}));
        expect(reported()).toEqual([
            ['Precalc', 'English', 30, thisYear],
            ['Biology', 'English', null, thisYear, 'Not using']
        ]);
    });
    it('reports a book on file as not in use until it is picked again', async () => {
        loggedIn({Books: [{name: 'Biology', students: 50}, {name: 'Precalc', students: 30}]});
        renderQuestions();
        const biology = await screen.findByRole('group', {name: 'Biology 2e'});

        await user.click(within(biology).getByRole('button', {name: 'I no longer use this book'}));
        expect(screen.queryByRole('group', {name: 'Biology 2e'})).toBeNull();
        expect(reported()).toEqual([
            ['Precalc', 'English', 30, thisYear],
            ['Biology', 'English', null, thisYear, 'Not using']
        ]);
        screen.getByText(/no longer use: Biology 2e\./);
        expect(document.activeElement?.className).toBe('book-use');
        await pick('Biology', 'Biology 2e');
        expect(reported()).toEqual([
            ['Precalc', 'English', 30, thisYear],
            ['Biology', 'English', 50, thisYear]
        ]);
        expect(screen.queryByText(/no longer use: /)).toBeNull();
        await user.click(screen.getByRole('button', {name: /Remove Biology/}));
        expect(reported()).toHaveLength(2);
    });
    it('does not report a book that was only picked by mistake', async () => {
        loggedIn({Books: [{name: 'Precalc', students: 30}]});
        renderQuestions();
        await pick('Biology', 'Biology 2e');
        await user.click(screen.getByRole('button', {name: /Remove Biology/}));
        expect(reported()).toEqual([['Precalc', 'English', 30, thisYear]]);
    });
    it('does not report a book dropped from a past year', async () => {
        loggedIn({Books: [{name: 'Biology', students: 50}]});
        renderQuestions({year: thisYear - 1});
        await user.click(await screen.findByRole('button', {name: /Remove Biology/}));
        expect(reported()).toEqual([]);
    });
    it.each([
        [thisYear - 1, 'I didn\'t use this book'],
        [thisYear + 1, 'I won\'t be using this book anymore']
    ])('words the not-using button for the year: %s', async (year, name) => {
        renderQuestions({year});
        await pick('Biology', 'Biology 2e');
        screen.getByRole('button', {name});
    });
    it('asks for a separate count for the year before', async () => {
        renderQuestions();
        await pick('Biology', 'Biology 2e');
        await pick('Precalc', 'Precalculus');
        const [biology, precalc] = screen.getAllByRole('spinbutton');

        await user.type(biology, '50');
        await user.type(precalc, '30');
        await user.click(screen.getByRole('checkbox', usedBefore));
        const group = screen.getByRole('group', {name: schoolYearLabel(thisYear - 1)});
        const before = within(group).getAllByRole<HTMLInputElement>('spinbutton');

        expect(before.map((i) => i.value)).toEqual(['', '']);
        expect(before.map((i) => i.validity.valid)).toEqual([false, false]);
        await user.type(before[0], '20');
        expect(before.map((i) => i.validity.valid)).toEqual([true, true]);
        expect(reported()).toEqual([
            ['Biology', 'English', 50, thisYear],
            ['Precalc', 'English', 30, thisYear],
            ['Biology', 'English', 20, thisYear - 1]
        ]);
        await user.click(screen.getByRole('checkbox', usedBefore));
        expect(reported()).toHaveLength(2);
    });
    it('does not ask about the year before when it is on file or still loading', async () => {
        loggedIn();
        const {unmount} = renderQuestions();

        await pick('Biology', 'Biology 2e');
        expect(screen.queryByRole('checkbox', usedBefore)).toBeNull();
        unmount();
        loggedIn({Books: [{name: 'Biology', students: 50}], yearsOnFile: [thisYear - 1]});
        renderQuestions();
        await screen.findByRole('spinbutton');
        expect(screen.queryByRole('checkbox', usedBefore)).toBeNull();
    });
    it('does not ask about the year before when the lookup failed', async () => {
        loggedIn({Books: [{name: 'Biology', students: 50}]});
        renderQuestions();
        await screen.findByRole('spinbutton');
        expect(screen.queryByRole('checkbox', usedBefore)).toBeNull();
    });
    it('names the book each count belongs to', async () => {
        loggedIn({Books: [{name: 'Biology', students: 50}, {name: 'Precalc', students: 30}]});
        renderQuestions();
        const biology = await screen.findByRole('group', {name: 'Biology 2e'});

        expect(within(biology).getByRole<HTMLInputElement>('spinbutton').value).toBe('50');
    });
    it('asks when only an older year is on file', async () => {
        loggedIn({Books: [{name: 'Biology', students: 50}], yearsOnFile: [thisYear - 2]});
        renderQuestions();
        await screen.findByRole('checkbox', usedBefore);
    });
    it('words the questions for the year being reported', async () => {
        const {unmount} = renderQuestions({year: thisYear + 1});

        await screen.findByText(`Which textbook(s) do you plan to use in ${schoolYearLabel(thisYear + 1)}?`);
        await pick('Biology', 'Biology 2e');
        screen.getByRole('spinbutton', {name: /do you expect/});
        screen.getByRole('checkbox', {name: new RegExp(`this book in ${schoolYearLabel(thisYear)}`)});
        unmount();
        renderQuestions({year: thisYear - 1});
        await screen.findByText(`Which textbook(s) did you use in ${schoolYearLabel(thisYear - 1)}?`);
        await pick('Biology', 'Biology 2e');
        screen.getByRole('spinbutton', {name: /used it/});
        expect(screen.queryByRole('checkbox', usedBefore)).toBeNull();
    });
    it('reports how a book is used only on forms that ask', async () => {
        const howUsing = () => JSON.parse(
            document.querySelector<HTMLInputElement>('[name="adoption_json"]')!.value
        ).Books[0].howUsing;
        const {unmount} = renderQuestions();

        await pick('Biology', 'Biology 2e');
        expect(screen.queryByRole('combobox')).toBeNull();
        expect(howUsing()).toBeUndefined();
        unmount();
        renderQuestions({askHowUsing: true});
        await pick('Biology', 'Biology 2e');
        expect(howUsing()).toBe('As the core textbook for my course');
        await user.click(screen.getByRole('combobox'));
        await user.click(screen.getByRole('option', {name: 'For my own knowledge or other work'}));
        expect(howUsing()).toBe('For my own knowledge or other work');
    });
});
