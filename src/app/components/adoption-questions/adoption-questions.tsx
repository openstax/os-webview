import React from 'react';
import {useIntl} from 'react-intl';
import BookSelector from '~/components/book-selector/book-selector';
import BookUse from '~/components/book-use/book-use';
import {captureEvent} from '~/helpers/posthog';
import {schoolYearLabel, type ReportYear} from '~/helpers/school-year';
import {lastCounts, type Adoption} from '~/models/renewals';
import type {SalesforceBook} from '~/helpers/books';
import type {BookReport} from './use-book-report';

const isAvailable = (book: SalesforceBook) => !book.comingSoon;

// Asked only when we know that year isn't on file, because a new count replaces the one there.
// Reports about a past year don't look further back.
function shouldAskYearBefore({baseYear, tense}: ReportYear, uuid?: string, adoptions?: Adoption) {
    const onFile = uuid ? adoptions?.yearsOnFile : [];

    return tense !== 'past' && onFile?.includes(baseYear - 1) === false;
}

// React Intl needs every message id spelled out
function useBookPrompt({baseYear, tense}: ReportYear) {
    const {formatMessage} = useIntl();
    const year = schoolYearLabel(baseYear);

    return {
        past: formatMessage({id: 'adoption.book-prompt.past'}, {year}),
        current: formatMessage({id: 'adoption.book-prompt.current'}, {year}),
        next: formatMessage({id: 'adoption.book-prompt.next'}, {year})
    }[tense];
}

// Which books, for which school year, and how many students: the same on every form that reports use
export default function AdoptionQuestions({
    report: {uuid, adoptions, year, selectedBooks, droppedBooks, toggleBook},
    askHowUsing
}: {
    report: BookReport;
    askHowUsing?: boolean;
}) {
    const {formatMessage} = useIntl();
    const prompt = useBookPrompt(year);
    const counts = React.useMemo(
        () => adoptions && lastCounts(adoptions),
        [adoptions]
    );
    const removeBook = React.useCallback(
        (book: SalesforceBook) => {
            captureEvent('book_selected', {'book_title': book.text, action: 'not_using'});
            toggleBook(book);
        },
        [toggleBook]
    );

    return (
        <React.Fragment>
            <BookSelector
                prompt={prompt}
                selectedBooks={selectedBooks}
                toggleBook={toggleBook}
                limit={5}
                additionalInstructions={formatMessage({id: 'adoption.instructions'})}
                includeFilter={isAvailable}
                usedBooks={adoptions?.Books}
                optional={droppedBooks.length > 0}
            />
            <BookUse
                books={selectedBooks}
                droppedBooks={droppedBooks}
                removeBook={removeBook}
                report={year}
                lastCounts={counts}
                askYearBefore={shouldAskYearBefore(year, uuid, adoptions)}
                askHowUsing={askHowUsing}
            />
        </React.Fragment>
    );
}
