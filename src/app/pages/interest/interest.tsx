import React, {useState, useRef} from 'react';
import useDocumentHead, {useCanonicalLink} from '~/helpers/use-document-head';
import FormHeader from '~/components/form-header/form-header';
import RoleSelector, {Option} from '~/components/role-selector/role-selector';
import useUserContext from '~/contexts/user';
import StudentForm from '~/components/student-form/student-form';
import MultiPageForm from '~/components/multi-page-form/multi-page-form';
import ContactInfo from '~/components/contact-info/contact-info';
import {useAfterSubmit} from '~/components/book-selector/after-form-submit';
import {captureEvent} from '~/helpers/posthog';
import {rememberSubmittedContact} from '~/models/submitted-contact';
import {formConditions, submissionProperties} from '~/helpers/form-conditions';
import BookSelector, {
    useSelectedBooks
} from '~/components/book-selector/book-selector';
import useFormTarget from '~/components/form-target/form-target';
import useSalesforceContext from '~/contexts/salesforce';
import StudentCount from '~/components/student-count/student-count';
import FormCheckboxgroup from '~/components/form-checkboxgroup/form-checkboxgroup';
import TrackingParameters from '~/components/tracking-parameters/tracking-parameters';
import {useIntl} from 'react-intl';
import './interest.scss';
import {SalesforceBook} from '~/helpers/books';

function useBundledValues() {
    const [bundledValues, setBundledValues] = useState('');
    const onChange = React.useCallback(
        (values: unknown[]) => setBundledValues(values.join('; ')),
        []
    );

    function BundledValuesInput() {
        return (
            <input
                type="hidden"
                name="how_did_you_hear"
                value={bundledValues}
            />
        );
    }

    return {onChange, BundledValuesInput};
}

function HowDidYouHear() {
    const {formatMessage} = useIntl();
    const options = [
        {
            value: 'Web search',
            label: formatMessage({id: 'interest.option.Web search'})
        },
        {
            value: 'Colleague',
            label: formatMessage({id: 'interest.option.Colleague'})
        },
        {
            value: 'Conference',
            label: formatMessage({id: 'interest.option.Conference'})
        },
        {value: 'Email', label: formatMessage({id: 'interest.option.Email'})},
        {
            value: 'Facebook',
            label: formatMessage({id: 'interest.option.Facebook'})
        },
        {
            value: 'Twitter',
            label: formatMessage({id: 'interest.option.Twitter'})
        },
        {
            value: 'Webinar',
            label: formatMessage({id: 'interest.option.Webinar'})
        },
        {
            value: 'Partner organization',
            label: formatMessage({id: 'interest.option.Partner organization'})
        }
    ];
    const {onChange, BundledValuesInput} = useBundledValues();

    return (
        <React.Fragment>
            <FormCheckboxgroup
                name="how_did_you_hear"
                longLabel={formatMessage({id: 'interest.how'})}
                instructions={formatMessage({
                    id: 'interest.select-instruction'
                })}
                options={options}
                onChange={onChange}
            />
            <BundledValuesInput />
        </React.Fragment>
    );
}

function BookSelectorPage({
    selectedBooksRef
}: {
    selectedBooksRef: React.MutableRefObject<SalesforceBook[]>;
}) {
    const [selectedBooks, toggleBook] = useSelectedBooks();
    const [students, setStudents] = useState('');
    const bookList = selectedBooks.map((b) => b.value).join('; ');
    const {formatMessage} = useIntl();

    selectedBooksRef.current = selectedBooks;

    return (
        <div className="page-2">
            <BookSelector
                prompt={formatMessage({id: 'interest.books-prompt'})}
                selectedBooks={selectedBooks}
                toggleBook={toggleBook}
                limit={5}
            />
            <StudentCount
                label={formatMessage({id: 'interest.students-prompt'})}
                hint={formatMessage({id: 'interest.students-hint'})}
                name="number_of_students"
                value={students}
                onChange={setStudents}
            />
            <input type="hidden" name="subject_interest" value={bookList} />
            <HowDidYouHear />
        </div>
    );
}

function FacultyForm({
    position,
    level,
    onPageChange,
    role
}: {
    position: string;
    level?: string;
    onPageChange?: (p: number) => void;
    role: string;
}) {
    const selectedBooksRef = useRef<SalesforceBook[]>([]);
    const conditionsRef = useRef<string[]>([]);
    const goToPartners = useAfterSubmit(selectedBooksRef, 'interest', conditionsRef);
    const {isLoggedIn} = useUserContext();
    const afterSubmit = React.useCallback(() => {
        captureEvent('interest_form_submitted', {
            'book_count': selectedBooksRef.current.length,
            ...submissionProperties(conditionsRef.current, position, Boolean(isLoggedIn))
        });
        goToPartners();
    }, [goToPartners, position, isLoggedIn]);
    const {onSubmit, submitting, FormTarget} = useFormTarget(afterSubmit);
    const {interestUrl} = useSalesforceContext();

    function validatePage(page: number) {
        return page === 1
            ? position !== 'Student'
            : selectedBooksRef.current.length > 0;
    }

    const doSubmit = React.useCallback(
        (form: HTMLFormElement) => {
            rememberSubmittedContact(form);
            conditionsRef.current = formConditions(form, selectedBooksRef.current, level);
            form.submit();
            onSubmit();
        },
        [onSubmit, level]
    );

    return (
        <React.Fragment>
            <FormTarget />
            <MultiPageForm
                validatePage={validatePage}
                action={interestUrl}
                onPageChange={onPageChange}
                onSubmit={doSubmit}
                submitting={submitting}
                target="form-target"
            >
                <React.Fragment>
                    <TrackingParameters />
                    <input type="hidden" name="position" value={position} />
                    <input type="hidden" name="role" value={role} />
                    <input
                        type="hidden"
                        name="lead_source"
                        value="Interest Form"
                    />
                    <ContactInfo />
                </React.Fragment>
                <BookSelectorPage selectedBooksRef={selectedBooksRef} />
            </MultiPageForm>
        </React.Fragment>
    );
}

export function InterestForm({role = 'Instructor'}) {
    const [selectedRole, setSelectedRole] = useState<Option>();
    const [hideRoleSelector, setHideRoleSelector] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const onPageChange = React.useCallback((page: number) => {
        setHideRoleSelector(page > 1);
        ref.current?.scrollIntoView();
    }, []);

    return (
        <div className="text-content" ref={ref}>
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
                    role={role}
                />
            </RoleSelector>
        </div>
    );
}

export default function InterestPage() {
    useDocumentHead({title: 'Interest Form'});
    useCanonicalLink();

    return (
        <main className="interest-form-v2">
            <FormHeader prefix="interest" />
            <img
                className="strips"
                src="/dist/images/components/strips.svg"
                height="10"
                alt=""
                role="presentation"
            />
            <InterestForm />
        </main>
    );
}
