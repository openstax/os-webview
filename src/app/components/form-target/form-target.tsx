import React from 'react';

export default function useFormTarget(afterSubmit?: () => void) {
    const [submitting, setSubmitting] = React.useState(false);
    // So onLoad is not redefined with every update of submitting
    const submittingRef = React.useRef(submitting);

    submittingRef.current = submitting;

    // A new FormTarget would replace the iframe and lose a response in flight,
    // so a changed callback must not redefine it
    const afterSubmitRef = React.useRef(afterSubmit);

    afterSubmitRef.current = afterSubmit;

    const onLoad = React.useCallback(() => {
        if (submittingRef.current) {
            setSubmitting(false);
            afterSubmitRef.current?.();
        }
    }, []);
    const FormTarget = React.useCallback(
        ({id = 'form-target'}) => (
            <iframe
                name={id}
                id={id}
                className="hidden"
                src=""
                width="0"
                height="0"
                tabIndex={-1}
                onLoad={onLoad}
            />
        ),
        [onLoad]
    );
    const onSubmit = React.useCallback(() => setSubmitting(true), []);

    return {onSubmit, submitting, FormTarget};
}
