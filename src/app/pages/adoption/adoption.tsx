import React, {useState, useRef, useCallback} from 'react';
import useDocumentHead, {useCanonicalLink} from '~/helpers/use-document-head';
import FormHeader from '~/components/form-header/form-header';
import {captureEvent} from '~/helpers/posthog';
import RoleSelector, {Option} from '~/components/role-selector/role-selector';
import StudentForm from '~/components/student-form/student-form';
import MultiPageForm from '~/components/multi-page-form/multi-page-form';
import ContactInfo from '~/components/contact-info/contact-info';
import {useAfterSubmit} from '~/components/book-selector/after-form-submit';
import {rememberSubmittedContact} from '~/models/submitted-contact';
import {formConditions, submissionProperties} from '~/helpers/form-conditions';
import useBookReport from '~/components/adoption-questions/use-book-report';
import AdoptionQuestions from '~/components/adoption-questions/adoption-questions';
import {SalesforceBook} from '~/helpers/books';
import useSalesforceContext from '~/contexts/salesforce';
import useFormTarget from '~/components/form-target/form-target';
import TrackingParameters from '~/components/tracking-parameters/tracking-parameters';
import useUserContext from '~/contexts/user';
import type {UserModelType} from '~/models/usermodel';
import SchoolOnFile from '~/components/school-on-file/school-on-file';
import {assertDefined} from '~/helpers/data';
import './adoption.scss';

function BookPage({
    selectedBooksRef,
    isAnsweredRef
}: {
    selectedBooksRef: React.MutableRefObject<SalesforceBook[]>;
    isAnsweredRef: React.MutableRefObject<boolean>;
}) {
    const report = useBookReport();
    const {selectedBooks, isAnswered} = report;

    selectedBooksRef.current = selectedBooks;
    isAnsweredRef.current = isAnswered;
    return (
        <React.Fragment>
            <AdoptionQuestions report={report} askHowUsing />
            <input
                type="hidden"
                name="subject_interest"
                value={selectedBooks.map((b) => b.value).join('; ')}
            />
        </React.Fragment>
    );
}

const roleToPosition: Record<string, string> = {
    instructor: 'Faculty',
    administrator: 'Administrator',
    librarian: 'Librarian',
    designer: 'Instructional Designer',
    adjunct: 'Adjunct Faculty',
    homeschool: 'Home School Teacher'
};

function positionFromRole(role: string) {
    return roleToPosition[role] ?? 'Other';
}

function HiddenField({name, value}: {name: string; value: string}) {
    return <input type="hidden" name={name} value={value} />;
}

function hiddenContactFields(userModel: UserModelType) {
    const a = userModel.accountsModel;

    return [
        ['first_name', userModel.first_name],
        ['last_name', userModel.last_name],
        ['email', userModel.email ?? ''],
        ['school', a?.school_name],
        ['school_type', a?.school_type],
        ['school_location', a?.school_location],
        ['salesforce_contact_id', userModel.salesforce_contact_id]
    ] as [string, string][];
}

function LoggedInContactInfo() {
    const {userModel} = useUserContext();

    const fields = hiddenContactFields(assertDefined(userModel));

    return (
        <React.Fragment>
            {fields.map(([name, value]) => (
                <HiddenField key={name} name={name} value={value} />
            ))}
            <SchoolOnFile
                school={userModel?.accountsModel?.school_name}
                requestedSchool={userModel?.accountsModel?.requested_school_name}
            />
        </React.Fragment>
    );
}

function FacultyForm({
    position,
    level,
    onPageChange
}: {
    position: string;
    level?: string;
    onPageChange: (page: number) => void;
}) {
    const selectedBooksRef = useRef<SalesforceBook[]>([]);
    const isAnsweredRef = useRef(false);
    const conditionsRef = useRef<string[]>([]);
    const afterSubmit = useAfterSubmit(selectedBooksRef, 'adoption', conditionsRef);
    const {onSubmit, submitting, FormTarget} = useFormTarget(afterSubmit);
    const {adoptionUrl} = useSalesforceContext();
    const {isLoggedIn} = useUserContext();
    const booksPage = isLoggedIn ? 1 : 2;
    const validatePage = useCallback(
        (page: number) => page !== booksPage || isAnsweredRef.current,
        [booksPage]
    );

    const doSubmit = useCallback(
        (form: HTMLFormElement) => {
            conditionsRef.current = formConditions(form, selectedBooksRef.current, level);
            captureEvent('adoption_form_submitted', {
                'book_count': selectedBooksRef.current.length,
                ...submissionProperties(conditionsRef.current, position, Boolean(isLoggedIn))
            });
            rememberSubmittedContact(form);
            form.submit();
            onSubmit();
        },
        [onSubmit, selectedBooksRef, level, position, isLoggedIn]
    );

    const hiddenFields = (
        <React.Fragment>
            <TrackingParameters />
            <input type="hidden" name="position" value={position} />
            <input type="hidden" name="role" value="Instructor" />
            <input
                type="hidden"
                name="lead_source"
                value="Adoption Form"
            />
            <input
                type="hidden"
                name="process_adoptions"
                value="true"
            />
        </React.Fragment>
    );

    const bookPage = <BookPage {...{selectedBooksRef, isAnsweredRef}} />;

    const pages = isLoggedIn
        ? [
            <React.Fragment key="books">
                {hiddenFields}
                <LoggedInContactInfo />
                {bookPage}
            </React.Fragment>
        ]
        : [
            <React.Fragment key="contact">
                {hiddenFields}
                <ContactInfo />
            </React.Fragment>,
            <React.Fragment key="books">
                {bookPage}
            </React.Fragment>
        ];

    return (
        <React.Fragment>
            <FormTarget />
            <MultiPageForm
                validatePage={validatePage}
                action={adoptionUrl}
                onPageChange={onPageChange}
                onSubmit={doSubmit}
                submitting={submitting}
                target="form-target"
            >
                {pages}
            </MultiPageForm>
        </React.Fragment>
    );
}

export default function AdoptionForm() {
    const [selectedRole, setSelectedRole] = useState<Option>();
    const [hideRoleSelector, setHideRoleSelector] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const {isLoggedIn} = useUserContext();
    const initialRender = useRef(true);
    const onPageChange = React.useCallback((page: number) => {
        setHideRoleSelector(page > 1);
        if (initialRender.current) {
            initialRender.current = false;
        } else {
            ref.current?.scrollIntoView();
        }
    }, []);

    useDocumentHead({title: 'Adoption Form'});
    useCanonicalLink();

    return (
        <main className={`adoption-form-v2${isLoggedIn ? ' logged-in' : ''}`}>
            <FormHeader prefix="adoption" />
            <img
                className="strips"
                src="/dist/images/components/strips.svg"
                height="10"
                alt=""
                role="presentation"
            />
            <div className="text-content" ref={ref}>
                <AdoptionFormContent
                    selectedRole={selectedRole}
                    setSelectedRole={setSelectedRole}
                    hideRoleSelector={hideRoleSelector}
                    onPageChange={onPageChange}
                />
            </div>
        </main>
    );
}

// Separate component to avoid nested ternary expressions in JSX
function AdoptionFormContent({
    selectedRole,
    setSelectedRole,
    hideRoleSelector,
    onPageChange
}: {
    selectedRole?: Option;
    setSelectedRole: (role: Option) => void;
    hideRoleSelector: boolean;
    onPageChange: (page: number) => void;
}) {
    const {userModel} = useUserContext();

    // Logged in with full user model loaded
    if (userModel) {
        return (
            <FacultyForm
                position={positionFromRole(userModel.self_reported_role)}
                onPageChange={onPageChange}
            />
        );
    }

    // Not logged in - show role selector
    return (
        <RoleSelector
            value={selectedRole}
            setValue={setSelectedRole}
            hidden={hideRoleSelector}
        >
            <StudentForm />
            <FacultyForm
                position={selectedRole?.salesforceName ?? ''}
                level={selectedRole?.level}
                onPageChange={onPageChange}
            />
        </RoleSelector>
    );
}
