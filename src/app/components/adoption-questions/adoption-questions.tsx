import React from 'react';
import {useIntl} from 'react-intl';
import BookSelector from '~/components/book-selector/book-selector';
import BookUse from '~/components/book-use/book-use';
import useUserContext from '~/contexts/user';
import {captureEvent} from '~/helpers/posthog';
import useReportYear, {schoolYearLabel, type ReportYear} from '~/helpers/school-year';
import useAdoptions, {lastCounts, type Adoption} from '~/models/renewals';
import type {SalesforceBook} from '~/helpers/books';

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
    selectedBooks,
    toggleBook,
    askHowUsing
}: {
    selectedBooks: SalesforceBook[];
    toggleBook: (book: SalesforceBook) => void;
    askHowUsing?: boolean;
}) {
    const {formatMessage} = useIntl();
    const {uuid} = useUserContext();
    const adoptions = useAdoptions(uuid);
    const report = useReportYear();
    const prompt = useBookPrompt(report);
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
            />
            <BookUse
                books={selectedBooks}
                removeBook={removeBook}
                report={report}
                lastCounts={counts}
                askYearBefore={shouldAskYearBefore(report, uuid, adoptions)}
                askHowUsing={askHowUsing}
            />
        </React.Fragment>
    );
}
