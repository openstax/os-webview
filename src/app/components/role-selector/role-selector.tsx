import React from 'react';
import LoaderPage from '~/components/jsx-helpers/loader-page';
import DropdownSelect from '~/components/select/drop-down/drop-down';
import {FormattedMessage, useIntl} from 'react-intl';
import useLanguageContext from '~/contexts/language';
import './role-selector.scss';

export type Option = {
    displayName: string;
    salesforceName: string;
    // "higher_ed", "k12" or "". Absent until the CMS sends it.
    level?: string;
};

export function RoleDropdown({
    options,
    setValue,
    name = 'subject'
}: {
    options: Option[];
    setValue: (role: Option) => void;
    name?: string;
}) {
    const optionsAsOptions = options.map((opt: Option) => ({
        label: opt.displayName,
        value: opt.salesforceName
    }));
    const {formatMessage} = useIntl();
    // Roles can share a salesforceName, so the label says which one was picked
    const onValueUpdate = React.useCallback(
        (_: string, {label}: {label: string}) =>
            setValue(options.find((opt) => opt.displayName === label) as Option),
        [options, setValue]
    );

    return (
        <DropdownSelect
            name={name}
            required
            options={optionsAsOptions}
            placeholder={formatMessage({id: 'selector.select-one'})}
            onValueUpdate={onValueUpdate}
        />
    );
}

type Props = {
    value?: Option;
    setValue: (role: Option) => void;
    hidden?: boolean;
    children: React.ReactNode[];
};

function RoleSelector({
    data: options,
    value,
    setValue,
    children,
    hidden
}: {
    data: Option[];
} & Props) {
    const [studentContent, facultyContent] = children;
    const role = value?.salesforceName;

    return (
        <div className="role-selector">
            <form data-region="selector">
                <label hidden={hidden}>
                    <FormattedMessage
                        id="role-selector.i-am"
                        defaultMessage="I am a"
                    />
                    <RoleDropdown options={options} setValue={setValue} />
                </label>
            </form>
            {role === 'Student' && studentContent}
            {!['', undefined, 'Student'].includes(role) && facultyContent}
        </div>
    );
}

export default function RoleSelectorLoader(props: Props) {
    const {language} = useLanguageContext();

    return (
        <LoaderPage
            slug={`snippets/roles?locale=${language}`}
            props={props}
            Child={RoleSelector}
        />
    );
}
