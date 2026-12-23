import React from 'react';
import SchoolCombobox from '~/components/school-combobox/school-combobox';
import useSchoolField from '~/components/school-combobox/use-school-field';

export default function SchoolSelector({initialValue}: {initialValue?: string}) {
    return (
        <SchoolCombobox
            field={useSchoolField(initialValue)}
            label="School"
            name="institution_name"
            placeholder="School where you work"
        />
    );
}

export function useDoSubmit(afterSubmit: () => void) {
    return React.useCallback((form: HTMLFormElement) => {
        form.submit();
        afterSubmit();
    }, [afterSubmit]);
}
