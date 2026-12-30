import React from 'react';
import {render, screen} from '@testing-library/preact';
import ShellContextProvider from '../../../helpers/shell-context';
import LetUsKnow from '~/pages/details/common/let-us-know/let-us-know';
import {DetailsContextProvider, type ContextValues} from '~/pages/details/context';
import * as PC from '~/contexts/personalization';
import * as PortalContext from '~/contexts/portal';
import type {UserStatus} from '~/contexts/user';

const defaultUser = () => ({userStatus: {} as UserStatus});
const mockUseUserContext = jest.fn(defaultUser);

jest.mock('~/contexts/user', () => ({
    ...jest.requireActual('~/contexts/user'),
    __esModule: true,
    default: () => mockUseUserContext()
}));

const englishTitle = 'Some book';
const polishTitle = 'Fizyka dla szkół wyższych. Tom 1';

function Component({title}: {title?: string}) {
    return (
        <ShellContextProvider>
            <LetUsKnow title={title} />
        </ShellContextProvider>
    );
}

describe('details/let-us-know', () => {
    afterEach(() => {
        mockUseUserContext.mockImplementation(defaultUser);
    });
    test('handles English title', () => {
        render(<Component title={englishTitle} />);

        screen.getByText('Using this book?', {exact: false});
    });
    test('handles Polish title', () => {
        render(<Component title={polishTitle} />);
        screen.getByText('Korzystasz z tej książki? Daj nam znać.');
    });
    test('hides itself from logged-in students', () => {
        mockUseUserContext.mockReturnValue({
            userStatus: {isStudent: true} as UserStatus
        });
        const {container} = render(<Component title={englishTitle} />);

        expect(container.textContent).toBe('');
    });
    test('stays visible for instructors awaiting verification', () => {
        mockUseUserContext.mockReturnValue({
            userStatus: {isStudent: true, pendingVerification: true} as UserStatus
        });
        render(<Component title={englishTitle} />);

        screen.getByText('Using this book?', {exact: false});
    });
    test('handles empty title', () => {
        const {container} = render(<Component />);

        expect(container.textContent).toBe('');
    });

    /* eslint-disable camelcase */
    describe('for a known instructor', () => {
        function renderFor({state = 'current', books = ['Physics'], segments = [], ...model}: {
            state?: 'current' | 'renewal_due' | 'lapsed';
            books?: string[];
            segments?: string[];
        } & Partial<ContextValues>) {
            jest.spyOn(PC, 'default').mockReturnValue({
                status: 'ready',
                data: {
                    v: 1,
                    audience: 'instructor',
                    segments,
                    adoption: {state, base_year: 2026, last_confirmed_base_year: 2025, books}
                },
                has: (segment: string) => segments.includes(segment)
            });
            const data = {salesforceAbbreviation: 'Physics', title: 'Physics', ...model} as ContextValues;

            render(
                <DetailsContextProvider contextValueParameters={{data}}>
                    <Component title={data.title} />
                </DetailsContextProvider>
            );
        }
        const atAssignableSchool = ['role:instructor', 'school:assignable'];
        const hrefs = () => screen.getAllByRole('link').map((link) => link.getAttribute('href'));

        afterEach(() => jest.restoreAllMocks());

        test('thanks them for this year\'s adoption instead of asking', () => {
            renderFor({});
            screen.getByText('You told us you’re using this book in 2026–27. Thank you!');
            expect(hrefs()).toEqual(['/interest?Physics']);
        });
        test.each(['renewal_due', 'lapsed'] as const)('asks them to renew when %s', (state) => {
            renderFor({state});
            screen.getByText('Still using this book? Let us know for 2026–27.');
            expect(hrefs()).toEqual(['/interest?Physics', '/renewal-form?from=book-page&year=2026']);
        });
        test('asks as usual about a book they have not adopted', () => {
            renderFor({books: ['Biology']});
            expect(hrefs()).toEqual(['/interest?Physics', '/adoption?Physics']);
        });
        test('keeps a K12 portal visitor in the portal', () => {
            jest.spyOn(PortalContext, 'default').mockReturnValue({
                portalPrefix: '/school',
                hrefInPortal: (href: string) => `/school${href}`
            } as ReturnType<typeof PortalContext.default>);
            renderFor({state: 'lapsed', segments: atAssignableSchool, assignableBook: true});
            expect(hrefs()).toEqual(['/school/assignable', '/school/renewal-form?from=book-page&year=2026']);
        });
        test('leaves the Polish buttons alone', () => {
            renderFor({title: polishTitle});
            screen.getByText('Korzystasz z tej książki? Daj nam znać.');
        });

        test('points out Assignable when their school has it', () => {
            renderFor({segments: atAssignableSchool, assignableBook: true});
            screen.getByText('Your school has Assignable. Use it with this book.');
            expect(hrefs()).toEqual(['/assignable']);
        });
        test.each([
            ['the book is not in Assignable', atAssignableSchool, false],
            ['they already use it', [...atAssignableSchool, 'assignable:user'], true],
            ['their school does not have it', ['role:instructor'], true],
            ['they are not a verified instructor', ['school:assignable'], true]
        ])('does not mention Assignable when %s', (_, segments, assignableBook) => {
            renderFor({segments, assignableBook});
            expect(hrefs()).toEqual(['/interest?Physics']);
        });
    });
    /* eslint-enable camelcase */
});
