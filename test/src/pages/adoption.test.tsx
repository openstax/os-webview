import React from 'react';
import {render, screen, fireEvent} from '@testing-library/preact';
import {useLocation} from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import AdoptionForm from '~/pages/adoption/adoption';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import {MainClassContextProvider} from '~/contexts/main-class';
import {SharedDataContextProvider} from '~/contexts/shared-data';
import {LanguageContextProvider} from '~/contexts/language';
import {PortalContextProvider} from '~/contexts/portal';
import {UserContextProvider} from '~/contexts/user';
import * as UM from '~/models/usermodel';
import * as PostHog from '~/helpers/posthog';
import * as CI from '~/components/contact-info/contact-info';
import * as Renewals from '~/models/renewals';
import userModel from '~/../../test/src/data/userModel';
import {getSubmittedContact, forgetSubmittedContact} from '~/models/submitted-contact';

jest.mock('~/helpers/use-document-head', () => ({
    __esModule: true,
    default: jest.fn(),
    useCanonicalLink: jest.fn()
}));

jest.spyOn(CI, 'default').mockReturnValue(<h1>Contact info</h1>);

function NavigationState() {
    return <output>{JSON.stringify(useLocation().state)}</output>;
}

describe('adoption-form', () => {
    const saveWarn = console.warn;
    const user = userEvent.setup();

    beforeAll(() => {
        console.warn = jest.fn();
    });
    afterAll(() => {
        console.warn = saveWarn;
    });

    beforeEach(async () => {
        render(
            <LanguageContextProvider>
                <SharedDataContextProvider>
                    <MemoryRouter
                        initialEntries={[
                            '/details/books/college-algebra',
                            '/adoption'
                        ]}
                    >
                        <MainClassContextProvider>
                            <AdoptionForm />
                        </MainClassContextProvider>
                    </MemoryRouter>
                </SharedDataContextProvider>
            </LanguageContextProvider>
        );
        await screen.findByText(/Let us know you're using/);
    });

    it('no form appears when Student role is selected', async () => {
        const listBoxes = screen.queryAllByRole('listbox');

        await user.click(listBoxes[1]);
        const options = await screen.findAllByRole('option', {hidden: true});
        const studentOption = options.find((o) => o.textContent === 'Student');

        await user.click(studentOption as HTMLElement);
        expect(await screen.queryByRole('form')).toBeNull();
    });
    it('form appears when role is selected', async () => {
        const listBoxes = screen.queryAllByRole('listbox');

        await user.click(listBoxes[1]);
        const options = await screen.findAllByRole('option', {hidden: true});
        const instructorOption = options.find(
            (o) => o.textContent === 'Instructor'
        );

        await user.click(instructorOption as HTMLElement);
        screen.getByRole('form');
        // Contact info has been mocked
        await user.click(screen.getByRole('button', {name: 'Next'}));
        // Reject submission when no books checked
        await user.click(screen.getByRole('button', {name: 'Submit'}));
        // Search to expand the subject section containing Biology
        await user.type(screen.getByRole('searchbox'), 'Biology');
        await user.click(
            (await screen.findAllByRole('checkbox', {name: 'Biology 2e'}))[0]
        );
        await user.type(screen.getByRole('spinbutton'), '12');
        await user.click(screen.getAllByRole('combobox').pop() as Element);
        await user.click(
            screen.getByRole('option', {
                name: 'As the core textbook for my course'
            })
        );
        console.error = jest.fn();
        const captureEvent = jest.spyOn(PostHog, 'captureEvent').mockImplementation(() => undefined);
        // Submit and get navigation error
        await user.click(screen.getByRole('button', {name: 'Submit'}));
        expect(captureEvent).toHaveBeenCalledWith('adoption_form_submitted', {
            book_count: 1, level: 'unknown', assignable_book: false, role: 'Faculty', signed_in: false
        });
        captureEvent.mockRestore();
        expect(console.error).toHaveBeenCalledWith(
            expect.stringContaining(
                'Not implemented: HTMLFormElement.prototype.submit'
            ),
            undefined
        );
    });
});
describe('adoption-form logged-in flow', () => {
    const user = userEvent.setup();

    beforeAll(() => {
        jest.spyOn(UM, 'useUserModel').mockReturnValue(
            userModel as unknown as UM.UserModelType
        );
    });

    afterAll(() => {
        jest.restoreAllMocks();
        jest.spyOn(CI, 'default').mockReturnValue(<h1>Contact info</h1>);
    });

    it('renders CMS header and single-page form', async () => {
        render(
            <LanguageContextProvider>
                <PortalContextProvider>
                    <SharedDataContextProvider>
                        <UserContextProvider>
                            <MemoryRouter
                                initialEntries={[
                                    '/details/books/college-algebra',
                                    '/adoption'
                                ]}
                            >
                                <MainClassContextProvider>
                                    <AdoptionForm />
                                    <NavigationState />
                                </MainClassContextProvider>
                            </MemoryRouter>
                        </UserContextProvider>
                    </SharedDataContextProvider>
                </PortalContextProvider>
            </LanguageContextProvider>
        );

        // CMS-driven header
        await screen.findByText(/Let us know you're using/);

        // No role selector in logged-in flow
        expect(screen.queryAllByRole('listbox')).toHaveLength(0);

        // Form is immediately visible (no role selection needed)
        screen.getByRole('form');

        // Hidden contact fields are populated from user model
        const hiddenFirst = document.querySelector(
            'input[name="first_name"]'
        ) as HTMLInputElement;

        expect(hiddenFirst.value).toBe('Roy');

        const hiddenLast = document.querySelector(
            'input[name="last_name"]'
        ) as HTMLInputElement;

        expect(hiddenLast.value).toBe('Johnson');

        const hiddenEmail = document.querySelector(
            'input[name="email"]'
        ) as HTMLInputElement;

        expect(hiddenEmail.value).toBe('rej2+verify.1@rice.edu');

        // Search to expand the subject section containing Biology
        await user.type(screen.getByRole('searchbox'), 'Biology');
        await user.click(
            (await screen.findAllByRole('checkbox', {name: 'Biology 2e'}))[0]
        );
        await user.type(screen.getByRole('spinbutton'), '12');
        await user.click(screen.getAllByRole('combobox').pop() as Element);
        await user.click(
            screen.getByRole('option', {
                name: 'As the core textbook for my course'
            })
        );

        console.error = jest.fn();
        forgetSubmittedContact();
        await user.click(screen.getByRole('button', {name: 'Submit'}));
        expect(getSubmittedContact()).toMatchObject({first_name: 'Roy', last_name: 'Johnson'});
        expect(console.error).toHaveBeenCalledWith(
            expect.stringContaining(
                'Not implemented: HTMLFormElement.prototype.submit'
            ),
            undefined
        );

        // The iframe loading moves on, carrying what the form answered
        fireEvent.load(document.getElementById('form-target') as HTMLIFrameElement);
        await screen.findByText(/"conditions":\["level:higher_ed"/);
    });
});
describe('adoption-form subject interest', () => {
    const user = userEvent.setup();

    beforeAll(() => {
        jest.spyOn(UM, 'useUserModel').mockReturnValue(
            userModel as unknown as UM.UserModelType
        );
    });

    afterAll(() => {
        jest.restoreAllMocks();
    });

    it('keeps the language suffix in subject_interest', async () => {
        render(
            <LanguageContextProvider>
                <SharedDataContextProvider>
                    <UserContextProvider>
                        <MemoryRouter
                            initialEntries={[
                                '/details/books/college-algebra',
                                '/adoption'
                            ]}
                        >
                            <MainClassContextProvider>
                                <AdoptionForm />
                            </MainClassContextProvider>
                        </MemoryRouter>
                    </UserContextProvider>
                </SharedDataContextProvider>
            </LanguageContextProvider>
        );

        await screen.findByText(/Let us know you're using/);
        await user.type(screen.getByRole('searchbox'), 'Cálculo');
        await user.click(
            (await screen.findAllByRole('checkbox', {name: /Cálculo/}))[0]
        );

        const subjectInterest = document.querySelector(
            'input[name="subject_interest"]'
        ) as HTMLInputElement;

        expect(subjectInterest.value).toBe('Calculus Volume 1 [Spanish]');
    });
});

describe('adoption-form with renewals data', () => {
    const Component = () => (
        <LanguageContextProvider>
            <SharedDataContextProvider>
                <UserContextProvider>
                    <MemoryRouter
                        initialEntries={[
                            '/details/books/college-algebra',
                            '/adoption'
                        ]}
                    >
                        <MainClassContextProvider>
                            <AdoptionForm />
                        </MainClassContextProvider>
                    </MemoryRouter>
                </UserContextProvider>
            </SharedDataContextProvider>
        </LanguageContextProvider>
    );

    beforeAll(() => {
        jest.spyOn(UM, 'useUserModel').mockReturnValue(
            userModel as unknown as UM.UserModelType
        );
    });

    afterAll(() => {
        jest.restoreAllMocks();
    });

    it('handles adoptions data with empty books array', async () => {
        // Mock useAdoptions to return empty Books array
        jest.spyOn(Renewals, 'default').mockReturnValue({
            Books: []
        });

        render(<Component />);

        await screen.findByText(/Let us know you're using/);

        // Form should render without errors
        screen.getByRole('form');
    });
});

describe('adoption-form with renewals Books data', () => {
    const Component = () => (
        <LanguageContextProvider>
            <SharedDataContextProvider>
                <UserContextProvider>
                    <MemoryRouter
                        initialEntries={[
                            '/details/books/college-algebra',
                            '/adoption'
                        ]}
                    >
                        <MainClassContextProvider>
                            <AdoptionForm />
                        </MainClassContextProvider>
                    </MemoryRouter>
                </UserContextProvider>
            </SharedDataContextProvider>
        </LanguageContextProvider>
    );

    beforeAll(() => {
        jest.spyOn(UM, 'useUserModel').mockReturnValue(
            userModel as unknown as UM.UserModelType
        );
    });

    afterAll(() => {
        jest.restoreAllMocks();
    });

    it('sends the counts from the last report', async () => {
        jest.spyOn(Renewals, 'default').mockReturnValue({
            Books: [
                {name: 'Biology', students: 50},
                {name: 'Precalc', students: 30}
            ]
        });

        render(<Component />);
        await screen.findAllByRole('spinbutton');
        const json = document.querySelector<HTMLInputElement>('[name="adoption_json"]')!.value;

        expect(JSON.parse(json).Books.map(({students}: {students: number}) => students)).toEqual([50, 30]);
        jest.restoreAllMocks();
    });
});

describe('adoption-form with different roles', () => {
    const Component = () => (
        <LanguageContextProvider>
            <SharedDataContextProvider>
                <UserContextProvider>
                    <MemoryRouter
                        initialEntries={[
                            '/details/books/college-algebra',
                            '/adoption'
                        ]}
                    >
                        <MainClassContextProvider>
                            <AdoptionForm />
                        </MainClassContextProvider>
                    </MemoryRouter>
                </UserContextProvider>
            </SharedDataContextProvider>
        </LanguageContextProvider>
    );

    afterEach(() => {
        jest.restoreAllMocks();
    });

    /* eslint-disable camelcase */
    it('maps administrator role to Administrator position (and handles undefined email)', async () => {
        const adminUserModel = {
            ...userModel,
            email: undefined,
            self_reported_role: 'administrator'
        };

        jest.spyOn(UM, 'useUserModel').mockReturnValue(
            adminUserModel as unknown as UM.UserModelType
        );

        render(<Component />);

        await screen.findByText(/Let us know you're using/);

        // Check that position hidden field has the correct value
        const positionField = document.querySelector(
            'input[name="position"]'
        ) as HTMLInputElement;

        expect(positionField.value).toBe('Administrator');
    });

    it('maps librarian role to Librarian position', async () => {
        const librarianUserModel = {
            ...userModel,
            self_reported_role: 'librarian'
        };

        jest.spyOn(UM, 'useUserModel').mockReturnValue(
            librarianUserModel as unknown as UM.UserModelType
        );

        render(<Component />);

        await screen.findByText(/Let us know you're using/);

        const positionField = document.querySelector(
            'input[name="position"]'
        ) as HTMLInputElement;

        expect(positionField.value).toBe('Librarian');
    });

    it('maps unknown role to Other position', async () => {
        const unknownRoleUserModel = {
            ...userModel,
            self_reported_role: 'unknown_role'
        };

        jest.spyOn(UM, 'useUserModel').mockReturnValue(
            unknownRoleUserModel as unknown as UM.UserModelType
        );

        render(<Component />);

        await screen.findByText(/Let us know you're using/);

        const positionField = document.querySelector(
            'input[name="position"]'
        ) as HTMLInputElement;

        expect(positionField.value).toBe('Other');
    });
    /* eslint-enable camelcase */
});

describe('adoption-form pending school change', () => {
    afterAll(() => {
        jest.restoreAllMocks();
    });

    it('shows the requested school and posts the confirmed one', async () => {
        jest.spyOn(UM, 'useUserModel').mockReturnValue({
            ...userModel,
            accountsModel: {...userModel.accountsModel, requested_school_name: 'Texas Tech'}
        } as unknown as UM.UserModelType);
        render(
            <LanguageContextProvider>
                <SharedDataContextProvider>
                    <UserContextProvider>
                        <MemoryRouter initialEntries={['/details/books/college-algebra', '/adoption']}>
                            <MainClassContextProvider>
                                <AdoptionForm />
                            </MainClassContextProvider>
                        </MemoryRouter>
                    </UserContextProvider>
                </SharedDataContextProvider>
            </LanguageContextProvider>
        );

        await screen.findByText('Texas Tech');
        expect(document.querySelector<HTMLInputElement>('input[name="school"]')?.value).toBe('Test University');
    });
});
