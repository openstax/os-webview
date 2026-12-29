import React from 'react';
import {useLocation} from 'react-router-dom';
import linkHelper from '~/helpers/link';
import useUserContext from '~/contexts/user';
import AdoptionQuestions from '~/components/adoption-questions/adoption-questions';
import {useSelectedBooks} from '~/components/book-selector/book-selector';
import MultiPageForm from '~/components/multi-page-form/multi-page-form';
import RenewalFields from '~/components/renewal-fields/renewal-fields';
import SchoolOnFile from '~/components/school-on-file/school-on-file';
import {WindowWithSettings} from '~/helpers/window-settings';
import './renewal-form.scss';

function FixedField({
    label,
    name,
    value
}: {
    label: string;
    name: string;
    value?: string;
}) {
    return (
        <div className="fixed-field">
            <label>{label}:</label> <span>{value}</span>
            <input type="hidden" name={name} value={value} />
        </div>
    );
}

function submitForm(form: HTMLFormElement) {
    form.submit();
}

function TheForm() {
    const {userStatus} = useUserContext();
    const {firstName, lastName, email, school, requestedSchool, uuid} = userStatus;
    const [selectedBooks, toggleBook] = useSelectedBooks();
    const {search} = useLocation();
    const params = new window.URLSearchParams(search);
    const returnTo = params.get('returnTo');
    const settings = (window as WindowWithSettings).SETTINGS;
    const validatePage = React.useCallback(
        () => selectedBooks.length > 0,
        [selectedBooks]
    );

    return (
        <MultiPageForm
            action={settings.renewalEndpoint}
            validatePage={validatePage}
            onSubmit={submitForm}
            submitting={false}
        >
            {[
                <React.Fragment key="books">
                    <RenewalFields
                        email={email}
                        uuid={uuid}
                        source={params.get('from') || 'email'}
                        books={selectedBooks.map(({value}) => value)}
                    />
                    {returnTo && (
                        <input type="hidden" name="success_location" value={returnTo} />
                    )}
                    <div className="fixed-fields">
                        <FixedField
                            label="First name"
                            name="first_name"
                            value={firstName}
                        />
                        <FixedField
                            label="Last name"
                            name="last_name"
                            value={lastName}
                        />
                        <input type="hidden" name="school" value={school} />
                        <SchoolOnFile school={school} requestedSchool={requestedSchool} />
                    </div>
                    <AdoptionQuestions
                        selectedBooks={selectedBooks}
                        toggleBook={toggleBook}
                    />
                </React.Fragment>
            ]}
        </MultiPageForm>
    );
}

function EnsureLoggedIn() {
    const {
        userStatus: {uuid}
    } = useUserContext();
    const defaultMsg = `Reporting your use of OpenStax helps us
    secure additional funding for future titles!`;
    const [adoptionInfo, _setAdoptionInfo] = React.useState(defaultMsg);

    React.useEffect(() => {
        if (!uuid) {
            const t = window.setTimeout(() => {
                window.location.assign(linkHelper.loginLink());
            }, 1000);

            return () => {
                window.clearTimeout(t);
            };
        }
        return undefined;
    }, [uuid]);

    if (!uuid) {
        return <div>You need to be logged in. Redirecting...</div>;
    }

    return (
        <React.Fragment>
            <div>{adoptionInfo}</div>
            <TheForm />
        </React.Fragment>
    );
}

export default function RenewalForm() {
    return (
        <div className="renewal-form page">
            <div className="boxed">
                <h1>Tell us about the OpenStax books you use</h1>
                <EnsureLoggedIn />
            </div>
        </div>
    );
}
