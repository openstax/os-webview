/* eslint-disable camelcase */
import React from 'react';
import {useLocation} from 'react-router-dom';
import {render, screen, fireEvent} from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import {describe, it, expect, beforeEach} from '@jest/globals';
import AdoptionForm from '~/pages/adoption/adoption';
import {InterestForm} from '~/pages/interest/interest';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import {MainClassContextProvider} from '~/contexts/main-class';
import {SharedDataContextProvider} from '~/contexts/shared-data';
import {LanguageContextProvider} from '~/contexts/language';
import {PortalContextProvider} from '~/contexts/portal';
import * as CI from '~/components/contact-info/contact-info';
import * as DH from '~/helpers/use-document-head';
import * as PostHog from '~/helpers/posthog';

const mockRoles = [
    {id: 1, displayName: 'Higher Education Instructor', salesforceName: 'Instructor', level: 'higher_ed'},
    {id: 2, displayName: 'K12 Teacher', salesforceName: 'Instructor', level: 'k12'}
];

jest.mock('~/helpers/use-page-data', () => {
    const actual = jest.requireActual('~/helpers/use-page-data');

    return {
        ...actual,
        __esModule: true,
        default: (slug: string, ...rest: []) => slug.startsWith('snippets/roles')
            ? mockRoles
            : actual.default(slug, ...rest)
    };
});

const user = userEvent.setup();

function NavigationState() {
    return <output>{JSON.stringify(useLocation().state)}</output>;
}

async function fillOut(form: React.JSX.Element) {
    render(
        <LanguageContextProvider>
            <PortalContextProvider>
                <SharedDataContextProvider>
                    <MemoryRouter initialEntries={['/adoption']}>
                        <MainClassContextProvider>
                            {form}
                            <NavigationState />
                        </MainClassContextProvider>
                    </MemoryRouter>
                </SharedDataContextProvider>
            </PortalContextProvider>
        </LanguageContextProvider>
    );
    // Change our mind between two roles that post the same position
    for (const name of ['Higher Education Instructor', 'K12 Teacher']) {
        await user.click((await screen.findAllByRole('combobox'))[0]);
        await user.click(screen.getAllByRole('option', {name, hidden: true})[0]);
    }
    expect(document.querySelector<HTMLInputElement>('input[name="position"]')?.value).toBe('Instructor');
    await user.click(screen.getByRole('button', {name: 'Next'}));
    await user.type(screen.getByRole('searchbox'), 'Biology');
    await user.click((await screen.findAllByRole('checkbox', {name: 'Biology 2e'}))[0]);
}

const submittedProperties = {
    book_count: 1, level: 'k12', assignable_book: false, role: 'Instructor', signed_in: false
};

async function expectK12Navigation() {
    fireEvent.load(document.getElementById('form-target') as HTMLIFrameElement);
    await screen.findByText(/"conditions":\["level:k12"\]/);
}

describe('forms with role levels', () => {
    let captureEvent: jest.SpiedFunction<typeof PostHog.captureEvent>;

    beforeEach(() => {
        jest.spyOn(CI, 'default').mockReturnValue(<h1>Contact info</h1>);
        jest.spyOn(DH, 'default').mockReturnValue();
        jest.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => undefined);
        captureEvent = jest.spyOn(PostHog, 'captureEvent').mockImplementation(() => undefined);
    });

    it('carries the level through the interest form', async () => {
        await fillOut(<InterestForm />);
        await user.type(screen.getByRole('spinbutton'), '12');
        await user.click(screen.getByRole('button', {name: 'Submit'}));
        await expectK12Navigation();
        expect(captureEvent).toHaveBeenCalledWith('interest_form_submitted', submittedProperties);
    });

    it('carries the level through the adoption form', async () => {
        await fillOut(<AdoptionForm />);
        await user.type(screen.getByRole('spinbutton'), '12');
        await user.click(screen.getAllByRole('combobox').pop() as Element);
        await user.click(screen.getByRole('option', {name: 'As the core textbook for my course'}));
        await user.click(screen.getByRole('button', {name: 'Submit'}));
        expect(captureEvent).toHaveBeenCalledWith('adoption_form_submitted', submittedProperties);
        await expectK12Navigation();
    });
});
