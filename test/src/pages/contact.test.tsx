import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/preact';
import {describe, it} from '@jest/globals';
import userEvent from '@testing-library/user-event';
import {Routes, Route} from 'react-router-dom';
import ContactPage from '~/pages/contact/contact';
import Form from '~/pages/contact/form';
import EmbeddedForm from '~/pages/contact/embedded';
import * as UPD from '~/helpers/use-page-data';
import * as UDH from '~/helpers/use-document-head';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import ShellContextProvider from '~/../../test/helpers/shell-context';
import InPortal from '~/../../test/helpers/in-portal';
import {SalesforceContextProvider} from '~/contexts/salesforce';
import * as SFF from '~/components/salesforce-form/salesforce-form';

const spyUsePageData = jest.spyOn(UPD, 'default');
/* eslint-disable max-len */
const pageData = {
    id: 318,
    meta: {
        slug: 'contact',
        seoTitle:
            'Let us know if you have any questions or comments about our content',
        searchDescription:
            'Do you have a question or comment about OpenStax and want to let us know? Fill out our Contact Us form. We would love to hear your thoughts!',
        type: 'pages.ContactUs',
        detailUrl: 'https://dev.openstax.org/apps/cms/api/v2/pages/318/',
        htmlUrl: 'https://dev.openstax.org/contact/',
        showInMenus: false,
        firstPublishedAt: '2016-06-23T10:25:21.881000-05:00',
        aliasOf: null,
        parent: {
            id: 29,
            meta: {
                type: 'pages.HomePage',
                detailUrl: 'https://dev.openstax.org/apps/cms/api/v2/pages/29/',
                htmlUrl: 'https://dev.openstax.org/'
            },
            title: 'Openstax Homepage'
        },
        locale: 'en'
    },
    title: 'Contact Us',
    tagline: 'If you have any questions or feedback, drop us a line!',
    mailingHeader: 'Mailing Address',
    mailingAddress:
        '<h3 data-block-key="nek5u">OpenStax</h3><p data-block-key="4sbtp">Rice University<br/>6100 Main Street MS-375<br/>Houston, TX 77005</p>',
    customerService:
        '<p data-block-key="9iesw"><b>Need help?</b><br/>Visit our <a href="https://help.openstax.org">Support Center</a>.<br/></p>',
    promoteImage: null,
    slug: 'pages/contact'
};

function Component({path='/contact'}) {
    return (
        <MemoryRouter initialEntries={[path]}>
            <ShellContextProvider>
                <SalesforceContextProvider>
                    <ContactPage />
                </SalesforceContextProvider>
            </ShellContextProvider>
        </MemoryRouter>
    );
}

jest.spyOn(SFF, 'default').mockImplementation(MockSfForm);
jest.spyOn(UDH, 'setPageTitleAndDescriptionFromBookData').mockImplementation(
    () => null
);

describe('contact page', () => {
    const user = userEvent.setup();

    it('returns loader page until data', () => {
        spyUsePageData.mockReturnValue(undefined);
        render(<Component />);

        expect(document.body.textContent).toBe('');
    });
    it('displays the form', async () => {
        spyUsePageData.mockReturnValue(pageData);
        render(<Component />);

        const getLoadingText = () => screen.getByText('Loading...');

        await waitFor(() => expect(getLoadingText).toThrow());
        const inputs = screen.getAllByRole('textbox');

        expect(inputs).toHaveLength(3);
        // Fill out the form
        await user.click(screen.getByRole('combobox'));
        const polskaOption = screen.getByRole('option', {
            name: 'OpenStax Polska'
        });

        await user.click(polskaOption as HTMLElement);
        const [nameBox, emailBox, messageBox] = [
            'Your Name',
            'Your Email Address',
            'Your Message'
        ].map((name) => screen.getByRole('textbox', {name}));
        const submitButton = screen.getByRole('button', {name: 'Submit'});

        fireEvent.change(nameBox, {target: {value: 'Username'}});
        fireEvent.change(emailBox, {target: {value: 'somebody@example.com'}});
        fireEvent.change(messageBox, {target: {value: 'message text'}});

        await user.click(submitButton);
    });
    it('displays as embedded', async () => {
        const setSubmitted = jest.fn();

        spyUsePageData.mockReturnValue(pageData);
        render(
            <MemoryRouter initialEntries={['/embedded/contact?body=1&body=2']}>
                <ShellContextProvider>
                    <SalesforceContextProvider>
                        <Form setSubmitted={setSubmitted} />
                    </SalesforceContextProvider>
                </ShellContextProvider>
            </MemoryRouter>
        );
        const getLoadingText = () => screen.getByText('Loading...');

        await waitFor(() => expect(getLoadingText).toThrow());
        const [questionBox, topicBox] = screen.getAllByRole('combobox');

        expect(questionBox.textContent).toBe('OpenStax Assignable');
        await user.click(topicBox);
        await user.click(screen.getByRole('option', {
            name: 'Grade book'
        }));

        const [nameBox, emailBox, messageBox] = [
            'Your Name',
            'Your Email Address',
            'Your Message'
        ].map((name) => screen.getByRole('textbox', {name}));
        const submitButton = screen.getByRole('button', {name: 'Submit'});

        fireEvent.change(nameBox, {target: {value: 'Username'}});
        fireEvent.change(emailBox, {target: {value: 'somebody@example.com'}});
        fireEvent.change(messageBox, {target: {value: 'message text'}});

        await user.click(submitButton);
        expect(setSubmitted).toHaveBeenCalledWith(true);
    });
});

describe('contact form', () => {
    const user = userEvent.setup();
    const zapierHook = 'https://hooks.zapier.com/hooks/catch/175480/3n62dhe/';
    const polskaEndpoint = '/apps/cms/api/mail/send_mail';

    // The Salesforce context loads its oid asynchronously; until it arrives the
    // form is replaced by a loading placeholder.
    async function renderForm(portal = '') {
        const prefix = portal ? `/${portal}` : '';
        const routes = (
            <Routes>
                <Route path={`${prefix}/contact`} element={<Form />} />
                <Route
                    path={`${prefix}/confirmation/contact`}
                    element={<div>Message sent</div>}
                />
            </Routes>
        );
        const result = render(
            <MemoryRouter initialEntries={[`${prefix}/contact`]}>
                <ShellContextProvider>
                    <SalesforceContextProvider>
                        {portal ? <InPortal portal={portal}>{routes}</InPortal> : routes}
                    </SalesforceContextProvider>
                </ShellContextProvider>
            </MemoryRouter>
        );

        await waitFor(() => expect(result.container.querySelector('form')).not.toBeNull());

        return result;
    }

    // The dropdown's toggle drops any open or close within 125ms of the last
    // one (toggle-context.ts), so clicks that land inside that window silently
    // do nothing. Let it lapse before each click that toggles the menu.
    const afterToggleThrottle = () => new Promise((resolve) => setTimeout(resolve, 150));

    async function chooseSubject(name: string) {
        await afterToggleThrottle();
        await user.click(screen.getAllByRole('combobox')[0]);
        await afterToggleThrottle();
        await user.click(await screen.findByRole('option', {name}));
    }

    it('posts to the address in the CMS settings when there is one', () => {
        const {SETTINGS} = window as unknown as {SETTINGS: {contactEndpoint?: string}};

        SETTINGS.contactEndpoint = 'https://dev.openstax.org/form-test/contact/';
        try {
            const {container} = render(<Component />);

            expect(container.querySelector('form')?.getAttribute('action')).toBe(SETTINGS.contactEndpoint);
        } finally {
            delete SETTINGS.contactEndpoint;
        }
    });
    it('posts to the Zapier hook, except for OpenStax Polska, which goes to the CMS', async () => {
        const {container} = await renderForm();
        const action = () => container.querySelector('form')?.getAttribute('action');

        expect(action()).toBe(zapierHook);

        await chooseSubject('OpenStax Polska');
        expect(action()).toBe(polskaEndpoint);

        await chooseSubject('Donations');
        expect(action()).toBe(zapierHook);
    });
    it('asks for an Assignable topic and tags the product only when Assignable is chosen', async () => {
        const {container} = await renderForm();
        const product = () =>
            container.querySelector<HTMLInputElement>('input[name="product"]')?.value;
        const topicQuestion = () =>
            screen.queryByText('What Assignable topic in particular?');

        expect(topicQuestion()).toBeNull();
        expect(product()).toBe('');

        await chooseSubject('OpenStax Assignable');
        expect(topicQuestion()).not.toBeNull();
        expect(product()).toBe('Assignable');

        await chooseSubject('General');
        expect(topicQuestion()).toBeNull();
        expect(product()).toBe('');
    });
    async function fillAndSubmit() {
        // The fields are required, so fill them in before submitting
        await user.type(screen.getByRole('textbox', {name: 'Your Name'}), 'Username');
        await user.type(
            screen.getByRole('textbox', {name: 'Your Email Address'}),
            'somebody@example.com'
        );
        await user.type(screen.getByRole('textbox', {name: 'Your Message'}), 'message text');
        await user.click(screen.getByRole('button', {name: 'Submit'}));
    }

    it('goes to the confirmation page after submitting outside the embedded form', async () => {
        await renderForm();
        await fillAndSubmit();

        expect(await screen.findByText('Message sent')).toBeTruthy();
    });
    it('goes to the confirmation page in the portal after submitting there', async () => {
        await renderForm('my-portal');
        await fillAndSubmit();

        expect(await screen.findByText('Message sent')).toBeTruthy();
    });
});

describe('embedded contact form', () => {
    afterEach(() => {
        window.history.replaceState(null, '', '/');
    });

    // The form reads the page's own URL, since it runs in an iframe
    function renderAt(path: string) {
        window.history.replaceState(null, '', path);
        render(
            <MemoryRouter initialEntries={[path]}>
                <SalesforceContextProvider>
                    <EmbeddedForm />
                </SalesforceContextProvider>
            </MemoryRouter>
        );
    }

    it.each([
        ['/embedded/contact?portal=school-portal&body=x', '/school-portal/subjects'],
        ['/embedded/contact?body=x', '/subjects'],
        // A crafted portal must not make the link go to another site
        ['/embedded/contact?portal=%2Fevil.example', '/subjects']
    ])('at %s links to the subjects page at %s', (path, subjectsHref) => {
        renderAt(path);

        expect(screen.getByRole('link', {name: 'subjects page'}).getAttribute('href')).toBe(subjectsHref);
    });
});

function MockSfForm({children, postTo, afterSubmit}: React.PropsWithChildren<{
    postTo: string;
    afterSubmit: () => void;
}>) {
    const onSubmit = React.useCallback(
        (event: Pick<Event, 'preventDefault'>) => {
            event?.preventDefault();
            afterSubmit();
        },
        [afterSubmit]
    );

    return (
        <React.Fragment>
            <form
                action={postTo} method="post"
                onSubmit={onSubmit}
            >
                <div className="form-content">
                    {children}
                </div>
            </form>
        </React.Fragment>
    );
}
