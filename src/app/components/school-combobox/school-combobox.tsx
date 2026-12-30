import React from 'react';
import {useIntl} from 'react-intl';
import cn from 'classnames';
import useSelectList from '~/helpers/use-select-list';
import {useMainSticky} from '~/helpers/main-class-hooks';
import {preconnectToSfapi} from '~/models/sfapi';
import type {SchoolSuggestion} from '~/models/use-school-suggestion-list';
import type {SchoolField} from './use-school-field';
import './school-combobox.scss';

const UNLISTED = 'unlisted';

type Item = SchoolSuggestion | typeof UNLISTED;

function useItems({schools, status, isOffering}: SchoolField) {
    return React.useMemo<Item[]>(
        () => !isOffering && ['ready', 'error'].includes(status) ? [...schools, UNLISTED] : schools,
        [schools, status, isOffering]
    );
}

function useStatusMessage({schools, status, isTruncated, isOffering}: SchoolField) {
    const {formatMessage} = useIntl();

    if (isOffering) {
        return formatMessage({id: 'school-search.from-email'});
    }
    if (status === 'ready' && schools.length > 0) {
        return isTruncated ? formatMessage({id: 'school-search.truncated'}) : '';
    }
    const messages = {
        idle: formatMessage({id: 'school-search.too-short'}),
        loading: formatMessage({id: 'school-search.searching'}),
        ready: formatMessage({id: 'school-search.no-matches'}),
        error: formatMessage({id: 'school-search.failed'})
    };

    return messages[status];
}

function ItemContent({item, value}: {item: Item; value: string}) {
    const {formatMessage} = useIntl();

    if (item === UNLISTED) {
        return (
            <React.Fragment>
                {formatMessage({id: 'school-search.use-typed'}, {name: value.trim()})}
            </React.Fragment>
        );
    }
    return (
        <React.Fragment>
            {item.name}
            {item.place && <span className="place">{item.place}</span>}
        </React.Fragment>
    );
}

function ListItem({
    item,
    id,
    active,
    value,
    ...handlers
}: {
    item: Item;
    id: string;
    active: boolean;
    value: string;
} & Pick<React.HTMLAttributes<HTMLDivElement>, 'onClick' | 'onMouseMove'>) {
    const ref = React.useRef<HTMLDivElement>(null);

    React.useLayoutEffect(() => {
        if (active) {
            ref.current?.scrollIntoView({block: 'nearest'});
        }
    }, [active]);

    return (
        <div
            role="option"
            id={id}
            ref={ref}
            aria-selected={active}
            className={cn('school-option', {active, unlisted: item === UNLISTED})}
            {...handlers}
        >
            <ItemContent item={item} value={value} />
        </div>
    );
}

function useValidationMessage(field: SchoolField, ref: React.RefObject<HTMLInputElement>) {
    const {formatMessage} = useIntl();
    const [validationMessage, setValidationMessage] = React.useState('');
    const searching = formatMessage({id: 'school-search.searching'});
    const choose = formatMessage({id: 'school-search.choose'});
    const unresolvedMessage = field.status === 'loading' ? searching : choose;
    const customMessage = field.isUnresolved ? unresolvedMessage : '';

    React.useLayoutEffect(() => {
        const input = ref.current as HTMLInputElement;

        input.setCustomValidity(customMessage);
        setValidationMessage(input.validationMessage);
    }, [ref, customMessage, field.value]);

    return validationMessage;
}

function useCombobox(field: SchoolField) {
    const [isOpen, setIsOpen] = React.useState(false);
    const items = useItems(field);
    const close = () => setIsOpen(false);
    const accept = (item: Item) => {
        if (item === UNLISTED) {
            field.declareUnlisted();
        } else {
            field.choose(item);
        }
        close();
    };
    const [activeIndex, handleListKey, setActiveIndex] = useSelectList<Item>({
        getItems: () => items,
        accept,
        cancel: close,
        searchable: false
    });
    const isExpanded = isOpen && (field.isOffering || field.value.trim() !== '');

    // Before the next key press, so Enter cannot act on a row that is gone
    React.useLayoutEffect(() => setActiveIndex(-1), [items, setActiveIndex]);

    // An unfinished name must not submit the form, but Enter does finish it.
    const finishOnEnter = (event: React.KeyboardEvent) => {
        if (event.key === 'Enter' && field.isUnresolved) {
            event.preventDefault();
            field.commit();
            // Several schools have this name, so Enter cannot finish it
            setIsOpen(field.isAmbiguous);
        }
    };
    const handleKeyWhenOpen = (event: React.KeyboardEvent) => {
        if (handleListKey(event)) {
            event.preventDefault();
            // Keeps Escape from also closing a dialog the form is in
            event.stopPropagation();
        } else {
            finishOnEnter(event);
        }
    };
    const handleKeyWhenClosed = (event: React.KeyboardEvent) => {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setIsOpen(true);
        } else {
            finishOnEnter(event);
        }
    };
    const onKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'Tab') {
            // Committing before focus moves lets Tab land on fields this reveals
            field.commit();
        } else if (event.key !== ' ') {
            (isExpanded ? handleKeyWhenOpen : handleKeyWhenClosed)(event);
        }
    };
    const onChange = ({target}: React.ChangeEvent<HTMLInputElement>) => {
        field.changeValue(target.value);
        setActiveIndex(-1);
        setIsOpen(true);
    };
    const onFocus = () => {
        preconnectToSfapi();
        if (field.isOffering && field.value === '') {
            setIsOpen(true);
        }
    };
    const onBlur = ({target}: React.FocusEvent<HTMLInputElement>) => {
        // Switching windows blurs the input but leaves it the active element
        if (document.activeElement !== target) {
            field.commit();
            close();
        }
    };

    return {
        items, isExpanded, activeIndex, setActiveIndex, accept,
        inputHandlers: {onKeyDown, onChange, onBlur, onFocus}
    };
}

function SchoolList({
    field,
    combobox,
    id,
    label
}: {
    field: SchoolField;
    combobox: ReturnType<typeof useCombobox>;
    id: string;
    label: string;
}) {
    const {items, isExpanded, activeIndex, setActiveIndex, accept} = combobox;
    const message = useStatusMessage(field);

    return (
        <div className="school-suggestions" hidden={!isExpanded}>
            <div
                className="school-suggestion-box"
                // Keeps focus in the input, so a click is not taken for leaving it
                onMouseDown={(event) => event.preventDefault()}
            >
                <div className="search-status" role="status">
                    {isExpanded && message}
                </div>
                <div role="listbox" id={id} aria-label={label}>
                    {isExpanded && items.map((item, i) => (
                        <ListItem
                            key={item === UNLISTED ? UNLISTED : item.id}
                            id={`${id}-${i}`}
                            item={item}
                            value={field.value}
                            active={i === activeIndex}
                            onClick={() => accept(item)}
                            onMouseMove={() => setActiveIndex(i)}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}

export default function SchoolCombobox({
    field,
    label,
    name,
    placeholder
}: {
    field: SchoolField;
    label: string;
    name: string;
    placeholder?: string;
}) {
    const id = React.useId();
    const listId = `${id}-list`;
    const ref = React.useRef<HTMLInputElement>(null);
    const combobox = useCombobox(field);
    const {isExpanded, activeIndex, inputHandlers} = combobox;
    const {formatMessage} = useIntl();
    const noteId = `${id}-note`;
    const validationMessage = useValidationMessage(field, ref);

    useMainSticky();

    return (
        <div className="form-input school-combobox">
            <div className="control-group">
                <label className="field-label" htmlFor={id}>{label}</label>
                <input
                    ref={ref}
                    id={id}
                    type="text"
                    name={name}
                    placeholder={placeholder}
                    required
                    autoComplete="off"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={isExpanded}
                    aria-controls={listId}
                    aria-describedby={noteId}
                    aria-activedescendant={
                        isExpanded && activeIndex > -1 ? `${listId}-${activeIndex}` : undefined
                    }
                    value={field.value}
                    {...inputHandlers}
                />
                <div className="school-note" id={noteId} aria-live="polite">
                    {field.isPrefilled && formatMessage({id: 'school-search.prefilled'})}
                </div>
                <div className="invalid-message">{validationMessage}</div>
                <SchoolList {...{field, combobox, label}} id={listId} />
            </div>
        </div>
    );
}
