import React from 'react';
import {render, waitFor} from '@testing-library/preact';
import {describe, it, expect} from '@jest/globals';
import * as Sentry from '@sentry/react';
import {useAfterSubmit} from '~/components/book-selector/after-form-submit';
import type {SalesforceBook} from '~/helpers/books';

const mockNavigate = jest.fn();
const mockFetchBooks = jest.fn();
const mockPageData = jest.fn();
const mockConditions = jest.fn();
let mockLinkPrefix = '';
let mockAnswered: string[] = [];
let mockForm: 'adoption' | 'interest' = 'adoption';
let mockSearch = '?Calculus';

jest.mock('@sentry/react', () => ({captureException: jest.fn()}));
jest.mock('~/models/books', () => ({
    __esModule: true,
    default: () => mockFetchBooks()
}));
jest.mock('react-router-dom', () => ({
    ...jest.requireActual('react-router-dom'),
    useNavigate: () => mockNavigate,
    useLocation: () => ({search: mockSearch})
}));
jest.mock('~/contexts/portal', () => ({
    __esModule: true,
    default: () => ({
        hrefInPortal: (href: string) => mockLinkPrefix && !href.startsWith(`${mockLinkPrefix}/`)
            ? `${mockLinkPrefix}${href}`
            : href
    })
}));
jest.mock('~/contexts/language', () => ({
    __esModule: true,
    default: () => ({language: 'es'})
}));
jest.mock('~/helpers/use-page-data', () => ({
    __esModule: true,
    default: (slug: string) => mockPageData(slug)
}));
jest.mock('~/helpers/use-audience-conditions', () => ({
    __esModule: true,
    default: () => mockConditions()
}));

const selectedBooks = [{value: 'Calculus [Spanish]', text: 'Cálculo'}] as SalesforceBook[];

function Submitter() {
    const selectedBooksRef = React.useRef(selectedBooks);
    const afterSubmit = useAfterSubmit(selectedBooksRef, mockForm, React.useRef(mockAnswered));

    React.useEffect(() => afterSubmit(), [afterSubmit]);
    return null;
}

describe('after-form-submit', () => {
    beforeEach(() => {
        mockSearch = '?Calculus';
        mockLinkPrefix = '';
        mockAnswered = [];
        mockForm = 'adoption';
        mockPageData.mockReset();
        mockConditions.mockReset();
        mockFetchBooks.mockClear();
        mockNavigate.mockClear();
        (Sentry.captureException as jest.Mock).mockClear();
    });

    it('navigates with the slug of the preselected book', async () => {
        mockFetchBooks.mockResolvedValue([
            {'salesforce_abbreviation': 'Calculus', 'book_state': 'live', slug: 'calculus-volume-1'}
        ]);
        render(<Submitter />);
        await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/partners', {
            state: {confirmation: true, book: ['Calculus'], bookTitles: ['Cálculo'], conditions: [], slug: 'calculus-volume-1'}
        }));
    });

    it('still navigates, and reports, when the book list fails', async () => {
        const failure = new Error('Failed to fetch books?format=json');

        mockFetchBooks.mockRejectedValue(failure);
        render(<Submitter />);
        await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/partners', {
            state: {confirmation: true, book: ['Calculus'], bookTitles: ['Cálculo'], conditions: [], slug: undefined}
        }));
        expect(Sentry.captureException).toHaveBeenCalledWith(failure);
    });

    it('navigates without asking for the book list when no book is preselected', async () => {
        mockSearch = '';
        render(<Submitter />);
        await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/partners', {
            state: {confirmation: true, book: ['Calculus'], bookTitles: ['Cálculo'], conditions: [], slug: undefined}
        }));
        expect(mockFetchBooks).not.toHaveBeenCalled();
    });

    describe('CMS destination', () => {
        const routing = {
            default: '/thanks',
            rules: [
                {conditions: ['role:instructor,status:verified', 'level:k12'], url: '/thanks-k12-instructor'},
                {conditions: ['role:instructor,status:verified'], url: '/thanks-instructor'},
                {conditions: ['level:k12', 'book:assignable'], url: '/thanks-k12-assignable'},
                {conditions: ['school:assignable'], url: '/thanks-assignable'}
            ]
        };

        async function destination() {
            mockSearch = '';
            render(<Submitter />);
            await waitFor(() => expect(mockNavigate).toHaveBeenCalled());
            return mockNavigate.mock.calls[0][0];
        }

        it('loads the form headings for the page language and keeps the state', async () => {
            mockPageData.mockReturnValue({adoptionNext: routing});
            expect(await destination()).toBe('/thanks');
            expect(mockPageData).toHaveBeenCalledWith('pages/form-headings?locale=es');
            expect(mockNavigate).toHaveBeenCalledWith('/thanks', {
                state: {confirmation: true, book: ['Calculus'], bookTitles: ['Cálculo'], conditions: [], slug: undefined}
            });
        });

        it('takes the first rule that matches, in order', async () => {
            mockPageData.mockReturnValue({adoptionNext: routing});
            mockConditions.mockReturnValue(['school:assignable', 'status:verified']);
            expect(await destination()).toBe('/thanks-instructor');
        });

        it('needs every group, and any slug within a group', async () => {
            mockPageData.mockReturnValue({adoptionNext: routing});
            mockConditions.mockReturnValue(['status:verified']);
            mockAnswered = ['level:k12'];
            expect(await destination()).toBe('/thanks-k12-instructor');
            expect(mockNavigate.mock.calls[0][1].state.conditions).toEqual(['level:k12']);
        });

        it('matches form answers while account conditions are still loading', async () => {
            mockPageData.mockReturnValue({adoptionNext: routing});
            mockConditions.mockReturnValue(undefined);
            mockAnswered = ['level:k12', 'book:assignable'];
            expect(await destination()).toBe('/thanks-k12-assignable');
        });

        it('takes a later rule when the earlier ones do not match', async () => {
            mockPageData.mockReturnValue({adoptionNext: routing});
            mockConditions.mockReturnValue(['school:assignable']);
            expect(await destination()).toBe('/thanks-assignable');
        });

        it('uses the field for its own form, under the portal prefix', async () => {
            mockForm = 'interest';
            mockLinkPrefix = '/portal';
            mockPageData.mockReturnValue({adoptionNext: routing, interestNext: {default: '/interested', rules: []}});
            expect(await destination()).toBe('/portal/interested');
        });

        it('does not repeat the prefix of a page already in the portal', async () => {
            mockLinkPrefix = '/portal';
            mockPageData.mockReturnValue({adoptionNext: {default: '/portal/thanks', rules: []}});
            expect(await destination()).toBe('/portal/thanks');
        });

        it.each([
            ['still loading', undefined],
            ['a failed request', {error: new Error('page not found')}],
            ['a CMS without the fields', {adoptionIntroHeading: 'x'}],
            ['null fields', {adoptionNext: null}],
            ['nothing configured', {adoptionNext: {default: null, rules: null}}]
        ])('goes to /partners with %s', async (_, data) => {
            mockPageData.mockReturnValue(data);
            expect(await destination()).toBe('/partners');
        });

        it.each([
            'https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', 'thanks'
        ])('refuses %j', async (url) => {
            mockPageData.mockReturnValue({adoptionNext: {default: url}});
            expect(await destination()).toBe('/partners');
        });

        it('skips rules with no conditions or a malformed one', async () => {
            mockPageData.mockReturnValue({adoptionNext: {
                default: '/thanks',
                rules: [
                    null,
                    {url: '/a'},
                    {conditions: 'role:anonymous', url: '/b'},
                    {conditions: [], url: '/c'},
                    {conditions: [null], url: '/d'},
                    {conditions: ['role:anonymous']}
                ]
            }});
            mockConditions.mockReturnValue(['role:anonymous']);
            expect(await destination()).toBe('/thanks');
        });
    });
});
