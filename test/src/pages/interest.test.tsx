import React from 'react';
import {useLocation} from 'react-router-dom';
import {render, screen, fireEvent} from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import InterestPage from '~/pages/interest/interest';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import {MainClassContextProvider} from '~/contexts/main-class';
import {SharedDataContextProvider} from '~/contexts/shared-data';
import {LanguageContextProvider} from '~/contexts/language';
import {PortalContextProvider} from '~/contexts/portal';
import * as CI from '~/components/contact-info/contact-info';
import * as DH from '~/helpers/use-document-head';
import * as PostHog from '~/helpers/posthog';
import {getSubmittedContact, forgetSubmittedContact} from '~/models/submitted-contact';

jest.spyOn(CI, 'default').mockReturnValue(<h1>Contact info</h1>);
jest.spyOn(DH, 'default').mockReturnValue();

function Path() {
    const {pathname} = useLocation();

    return <div className="path">{pathname}</div>;
}

function Component() {
    return (
        <LanguageContextProvider>
            <PortalContextProvider>
                <SharedDataContextProvider>
                    <MemoryRouter
                        initialEntries={[
                            '/details/books/college-algebra',
                            '/adoption'
                        ]}
                    >
                        <MainClassContextProvider>
                            <InterestPage />
                            <Path />
                        </MainClassContextProvider>
                    </MemoryRouter>
                </SharedDataContextProvider>
            </PortalContextProvider>
        </LanguageContextProvider>
    );
}

const user = userEvent.setup();

describe('interest form', () => {
    it('renders', async () => {
        render(<Component />);
        const roleSelector = await screen.findByRole('combobox');

        await user.click(roleSelector);
        const options = screen.getAllByRole('option');

        await user.click(
            options.find((o) => o.textContent === 'Student') as Element
        );
        screen.findByText("Students don't need to fill out any forms", {
            exact: false
        });
        await user.click(
            options.find((o) => o.textContent === 'Other') as Element
        );
        await user.click(screen.getByRole('button', {name: 'Next'}));
        await user.type(screen.getByRole('spinbutton'), '12');
        // Not submitted without a book
        const submit = jest.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => undefined);

        await user.click(screen.getByRole('button', {name: 'Submit'}));
        expect(submit).not.toHaveBeenCalled();
        // Search to expand the subject section containing Biology
        await user.type(screen.getByRole('searchbox'), 'Biology');
        await user.click(
            (await screen.findAllByRole('checkbox', {name: 'Biology 2e'}))[0]
        );

        // The value in here should update, but it doesn't work in Jest.
        // const bundledInput = () => document.querySelector('[name="how_did_you_hear"]') as HTMLInputElement;

        await user.click(screen.getByRole('checkbox', {name: 'Web search'}));
        await user.click(screen.getByRole('checkbox', {name: 'Email'}));
        forgetSubmittedContact();
        await user.click(screen.getByRole('button', {name: 'Submit'}));
        expect(submit).toHaveBeenCalled();
        expect(getSubmittedContact()).toHaveProperty('first_name');
        submit.mockRestore();

        // The hidden iframe loading is what tells the form the submission went through
        const captureEvent = jest.spyOn(PostHog, 'captureEvent').mockImplementation(() => undefined);

        fireEvent.load(document.getElementById('form-target') as HTMLIFrameElement);
        expect(captureEvent).toHaveBeenCalledWith('interest_form_submitted', {
            book_count: 1, level: 'unknown', assignable_book: false, role: 'Other', signed_in: false
        });
        captureEvent.mockRestore();
    });
    it('navigates to previous page', async () => {
        render(<Component />);
        const roleSelector = await screen.findByRole('combobox');

        await user.click(roleSelector);
        const options = screen.getAllByRole('option');

        await user.click(
            options.find((o) => o.textContent === 'Student') as Element
        );
        screen.findByText("Students don't need to fill out any forms", {
            exact: false
        });
        await user.click(screen.getByRole('button', {name: 'Go back'}));
        expect(document.querySelector('.path')?.textContent).toBe('/details/books/college-algebra');
    });
});
