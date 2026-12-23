import React, {useState, useRef, useLayoutEffect} from 'react';
import './form-input.scss';

type InputProps = {
    Tag?: keyof JSX.IntrinsicElements;
} & React.InputHTMLAttributes<HTMLInputElement>;

function ValidatingInput({
    value,
    inputProps,
    onChange
}: {
    value: string;
    inputProps: InputProps;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
    const [validationMessage, setValidationMessage] = useState('');
    const ref = useRef<HTMLElement & {validationMessage: string}>(null);
    const Tag = inputProps.Tag || 'input';

    useLayoutEffect(
        () => setValidationMessage(ref.current?.validationMessage as string),
        [value]
    );

    return (
        <React.Fragment>
            {/* @ts-expect-error too complex */}
            <Tag ref={ref} onChange={onChange} value={value} {...inputProps} />
            <div className="invalid-message">{validationMessage}</div>
        </React.Fragment>
    );
}

export default function FormInput({
    label,
    longLabel,
    inputProps
}: {
    label?: string;
    longLabel?: string;
    inputProps: InputProps;
}) {
    const [value, setValue] = useState(inputProps.value?.toString() ?? '');
    const {onChange: otherOnChange, value: _initialValue, ...otherProps} = inputProps;
    const onChange = React.useCallback(
        (event: React.ChangeEvent<HTMLInputElement>) => {
            otherOnChange?.(event);
            setValue(event.target.value);
        },
        [otherOnChange]
    );
    const id = React.useId();

    return (
        <label className="form-input">
            <div className="control-group">
                {label && (
                    <label className="field-label" htmlFor={id}>
                        {label}
                    </label>
                )}
                {longLabel && (
                    <label className="field-long-label">{longLabel}</label>
                )}
                <ValidatingInput
                    value={value}
                    inputProps={{...otherProps, id}}
                    onChange={onChange}
                />
            </div>
        </label>
    );
}
