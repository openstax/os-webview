import React from 'react';
import {useIntl} from 'react-intl';
import FormSelect from '~/components/form-select/form-select';
import StudentCount from '~/components/student-count/student-count';
import {adoptionOptions} from '~/contexts/salesforce';
import adoptionJson, {NOT_USING} from '~/helpers/adoption-json';
import {schoolYearLabel, type ReportYear} from '~/helpers/school-year';
import type {SalesforceBook} from '~/helpers/books';
import './book-use.scss';

type Answers = Record<string, string>;
type Counts = Record<string, string | number | null>;

function useAnswers() {
    const [answers, setAnswers] = React.useState<Answers>({});
    const answer = React.useCallback(
        (book: string, value: string) =>
            setAnswers((prev) => ({...prev, [book]: value})),
        []
    );

    return [answers, answer] as const;
}

function HowUsing({book, tense, setHowUsing}: {
    book: SalesforceBook;
    tense: ReportYear['tense'];
    setHowUsing: (book: string, howUsing: string) => void;
}) {
    const {formatMessage} = useIntl();
    // The select reports its value each time this function changes
    const onChange = React.useCallback(
        (value: string) => setHowUsing(book.value, value),
        [book, setHowUsing]
    );
    const label = {
        past: formatMessage({id: 'how-using.usage-label.past'}),
        current: formatMessage({id: 'how-using.usage-label.current'}),
        next: formatMessage({id: 'how-using.usage-label.next'})
    }[tense];
    const options = React.useMemo(() => {
        const labels = {
            core: formatMessage({id: 'how-using.core'}),
            recommended: formatMessage({id: 'how-using.recommended'}),
            outside: formatMessage({id: 'how-using.outside'}),
            self: formatMessage({id: 'how-using.self'})
        };

        return adoptionOptions.map((option) => ({
            ...option,
            label: labels[option.key],
            selected: option.key === 'core'
        }));
    }, [formatMessage]);

    return (
        <FormSelect
            name={`hufs_${book.text}`}
            label={label}
            options={options}
            selectAttributes={{
                name: `hu_${book.text}`,
                placeholder: formatMessage({id: 'how-using.core'}),
                required: true
            }}
            onValueUpdate={onChange}
        />
    );
}

// Asked only when we don't have that year, because a new count replaces the one on file
function YearBefore({books, baseYear, used, setUsed, counts, setCount}: {
    books: SalesforceBook[];
    baseYear: number;
    used: boolean;
    setUsed: (used: boolean) => void;
    counts: Answers;
    setCount: (book: string, count: string) => void;
}) {
    const {formatMessage} = useIntl();
    const anyCount = books.some(({value}) => counts[value]);

    return (
        <div className="year-before">
            <label className="used-before">
                <input
                    type="checkbox"
                    checked={used}
                    onChange={(event) => setUsed(event.currentTarget.checked)}
                />
                {formatMessage(
                    {id: 'book-use.year-before'},
                    {count: books.length, year: schoolYearLabel(baseYear)}
                )}
            </label>
            {used && (
                <div
                    role="group"
                    aria-label={schoolYearLabel(baseYear)}
                    className="year-before-counts"
                >
                    <div className="hint">
                        {formatMessage(
                            {id: 'book-use.year-before-hint'},
                            {count: books.length}
                        )}
                    </div>
                    {books.map((book) => (
                        <StudentCount
                            key={book.value}
                            label={book.text}
                            value={counts[book.value] ?? ''}
                            onChange={(count) => setCount(book.value, count)}
                            required={!anyCount}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

function CurrentCount({tense, count, lastCount, setCount}: {
    tense: ReportYear['tense'];
    count?: string;
    lastCount?: number | null;
    setCount: (count: string) => void;
}) {
    const {formatMessage} = useIntl();
    const onFile = lastCount ? lastCount.toString() : '';
    const untouched = count === undefined;
    const label = {
        past: formatMessage({id: 'book-use.students.past'}),
        current: formatMessage({id: 'book-use.students.current'}),
        next: formatMessage({id: 'book-use.students.next'})
    }[tense];

    return (
        <StudentCount
            key={onFile}
            label={label}
            hint={
                untouched && onFile
                    ? formatMessage({id: 'book-use.last-count'})
                    : undefined
            }
            value={untouched ? onFile : count}
            onChange={setCount}
        />
    );
}

function NotUsing({tense, titleId, onClick}: {
    tense: ReportYear['tense'];
    titleId: string;
    onClick: () => void;
}) {
    const {formatMessage} = useIntl();
    const label = {
        past: formatMessage({id: 'book-use.not-using.past'}),
        current: formatMessage({id: 'book-use.not-using.current'}),
        next: formatMessage({id: 'book-use.not-using.next'})
    }[tense];

    return (
        <button
            type="button"
            className="not-using"
            aria-describedby={titleId}
            onClick={onClick}
        >
            {label}
        </button>
    );
}

function BookCard({book, removeBook, tense, count, lastCount, setCount, setHowUsing}: {
    book: SalesforceBook;
    removeBook: (book: SalesforceBook) => void;
    tense: ReportYear['tense'];
    count?: string;
    lastCount?: number | null;
    setCount: (book: string, count: string) => void;
    setHowUsing?: (book: string, howUsing: string) => void;
}) {
    const titleId = React.useId();

    return (
        <div className="book-card" role="group" aria-labelledby={titleId}>
            <div className="book-card-header">
                {book.coverUrl && (
                    <img src={book.coverUrl} alt="" className="book-cover" />
                )}
                <span className="book-title" id={titleId}>{book.text}</span>
                <NotUsing tense={tense} titleId={titleId} onClick={() => removeBook(book)} />
            </div>
            <div className="book-card-fields">
                <CurrentCount
                    tense={tense}
                    count={count}
                    lastCount={lastCount}
                    setCount={(value) => setCount(book.value, value)}
                />
                {setHowUsing && (
                    <HowUsing book={book} tense={tense} setHowUsing={setHowUsing} />
                )}
            </div>
        </div>
    );
}

function reportedBooks(
    books: SalesforceBook[],
    baseYear: number,
    counts: Counts,
    howUsing?: Answers
) {
    return books.map(({value}) => ({
        value,
        baseYear,
        students: Number(counts[value]) || null,
        howUsing: howUsing && (howUsing[value] || adoptionOptions[0].value)
    }));
}

function DroppedBooks({books}: {books: SalesforceBook[]}) {
    const {formatMessage} = useIntl();

    return (
        <div className="hint" role="status">
            {books.length > 0 && formatMessage(
                {id: 'book-use.dropped'},
                {books: books.map(({text}) => text).join(', ')}
            )}
        </div>
    );
}

const noCounts = {};

export default function BookUse({
    books,
    droppedBooks,
    removeBook,
    report: {baseYear, tense},
    lastCounts = noCounts,
    askYearBefore,
    askHowUsing
}: {
    books: SalesforceBook[];
    droppedBooks: SalesforceBook[];
    removeBook: (book: SalesforceBook) => void;
    report: ReportYear;
    lastCounts?: Record<string, number | null>;
    askYearBefore: boolean;
    askHowUsing?: boolean;
}) {
    const {formatMessage} = useIntl();
    const [counts, setCount] = useAnswers();
    const [countsBefore, setCountBefore] = useAnswers();
    const [howUsing, setHowUsing] = useAnswers();
    const [usedBefore, setUsedBefore] = React.useState(false);
    const ref = React.useRef<HTMLDivElement>(null);
    const removeCard = (book: SalesforceBook) => {
        // The focused button is about to disappear
        ref.current?.focus({preventScroll: true});
        removeBook(book);
    };
    const reported = (year: number, countsThatYear: Counts) =>
        reportedBooks(books, year, countsThatYear, askHowUsing ? howUsing : undefined);
    const reportedBefore = askYearBefore && usedBefore
        ? reported(baseYear - 1, countsBefore).filter(({students}) => students)
        : [];
    const json = adoptionJson([
        ...reported(baseYear, {...lastCounts, ...counts}),
        ...reportedBefore,
        ...droppedBooks.map(({value}) => ({
            value,
            baseYear,
            students: null,
            howUsing: NOT_USING
        }))
    ]);

    return (
        <div className="book-use" ref={ref} tabIndex={-1}>
            <input type="hidden" name="adoption_json" value={json} />
            <DroppedBooks books={droppedBooks} />
            {books.length > 0 && (
                <React.Fragment>
                    <div className="hint">{formatMessage({id: 'book-use.hint'})}</div>
                    {books.map((book) => (
                        <BookCard
                            key={book.value}
                            book={book}
                            removeBook={removeCard}
                            tense={tense}
                            count={counts[book.value]}
                            lastCount={lastCounts[book.value]}
                            setCount={setCount}
                            setHowUsing={askHowUsing ? setHowUsing : undefined}
                        />
                    ))}
                    {askYearBefore && (
                        <YearBefore
                            books={books}
                            baseYear={baseYear - 1}
                            used={usedBefore}
                            setUsed={setUsedBefore}
                            counts={countsBefore}
                            setCount={setCountBefore}
                        />
                    )}
                </React.Fragment>
            )}
        </div>
    );
}
