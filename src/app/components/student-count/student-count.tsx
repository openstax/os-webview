import React from 'react';
import './student-count.scss';

const MAX_STUDENTS = 999;

export default function StudentCount({
    label,
    hint,
    value,
    onChange,
    name,
    required = true
}: {
    label: string;
    hint?: string;
    value: string;
    onChange: (value: string) => void;
    name?: string;
    required?: boolean;
}) {
    const id = React.useId();
    const hintId = `${id}-hint`;
    const ref = React.useRef<HTMLInputElement>(null);
    const [validationMessage, setValidationMessage] = React.useState('');
    // A larger count already on file has to stay valid
    const [max] = React.useState(Math.max(MAX_STUDENTS, Number(value)));

    React.useLayoutEffect(
        () => setValidationMessage((ref.current as HTMLInputElement).validationMessage),
        [value, required]
    );

    return (
        <div className="student-count">
            <label htmlFor={id}>{label}</label>
            {hint && <div className="hint" id={hintId}>{hint}</div>}
            <input
                ref={ref}
                id={id}
                type="number"
                name={name}
                min="1"
                max={max}
                required={required}
                value={value}
                onChange={(event) => onChange(event.currentTarget.value)}
                aria-describedby={hint ? hintId : undefined}
            />
            <div className="invalid-message">{validationMessage}</div>
        </div>
    );
}
