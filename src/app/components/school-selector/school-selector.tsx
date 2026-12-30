import React from 'react';
import SchoolCombobox from '~/components/school-combobox/school-combobox';
import useSchoolField from '~/components/school-combobox/use-school-field';
import FormSelect from '~/components/form-select/form-select';
import FormRadioGroup from '~/components/form-radiogroup/form-radiogroup';
import {
    schoolTypeValues,
    useSchoolsForEmail,
    type SchoolSuggestion as School
} from '~/models/use-school-suggestion-list';
import {useIntl, FormattedMessage} from 'react-intl';
import './school-selector.scss';

export default function SchoolSelector({initialValue = '', email = ''}) {
    const field = useSchoolField(initialValue, useSchoolsForEmail(initialValue ? '' : email));
    const {selectedSchool, isUnlisted, status} = field;
    const {formatMessage} = useIntl();

    return (
        <div>
            <SchoolCombobox
                field={field}
                label={formatMessage({id: 'contact-info.school'})}
                name="school"
            />
            {selectedSchool && <SchoolHiddenInfo school={selectedSchool} />}
            {isUnlisted && <SchoolInfo searchFailed={status === 'error'} />}
        </div>
    );
}

function SchoolInfo({searchFailed}: {searchFailed: boolean}) {
    const {formatMessage} = useIntl();
    // Because they have to be statically evaluate-able
    const schoolTypeLabels = {
        'College/University (4)': formatMessage({id: 'school-type.College/University (4)'}),
        'Technical/Community College (2)': formatMessage({id: 'school-type.Technical/Community College (2)'}),
        'Career School/For-Profit (2)': formatMessage({id: 'school-type.Career School/For-Profit (2)'}),
        'High School': formatMessage({id: 'school-type.High School'}),
        'K-12 School': formatMessage({id: 'school-type.K-12 School'}),
        'Home School': formatMessage({id: 'school-type.Home School'}),
        'Other': formatMessage({id: 'school-type.Other'})
    };
    const schoolTypeOptions = schoolTypeValues.map(
        (value) => ({
            label: schoolTypeLabels[value],
            value
        })
    );
    const schoolTypeLabel = formatMessage({id: 'contact-info.school-type-label'});
    const schoolLocationLabel = formatMessage({id: 'contact-info.school-location-label'});

    return (
        <div className="school-info">
            <div className="instructions">
                {searchFailed ? (
                    <FormattedMessage id="contact-info.school-search-failed" />
                ) : (
                    <FormattedMessage id="contact-info.school-not-found" />
                )}
            </div>
            <FormSelect
                label={schoolTypeLabel}
                name="school_type"
                selectAttributes={{required: true}}
                options={schoolTypeOptions}
            />
            <FormRadioGroup
                longLabel={schoolLocationLabel}
                name="school_location"
                options={[
                    {label: formatMessage({id: 'yes'}), value: 'Domestic'},
                    {label: formatMessage({id: 'no'}), value: 'Foreign'}
                ]}
                required
            />
        </div>
    );
}


function SchoolHiddenInfo({school}: {school: School}) {
    return (
        <React.Fragment>
            <input type="hidden" name="school_type" value={school.type} />
            <input type="hidden" name="school_location" value={school.location} />
            <input
                type="hidden" name="school_total_enrollment"
                value={school.total_school_enrollment}
            />
        </React.Fragment>
    );
}

