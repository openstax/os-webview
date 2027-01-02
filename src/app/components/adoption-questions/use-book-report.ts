import React from 'react';
import {useSelectedBooks} from '~/components/book-selector/book-selector';
import useUserContext from '~/contexts/user';
import useReportYear from '~/helpers/school-year';
import useAdoptions, {type Adoption} from '~/models/renewals';
import type {SalesforceBook} from '~/helpers/books';

// Salesforce tracks use by book, whatever the edition's language
const bookName = ({value}: SalesforceBook) => value.replace(/ *\[.*/, '');

function dropped(
    removed: SalesforceBook[],
    selected: SalesforceBook[],
    used: Adoption['Books'] = []
) {
    const settled = new Set(selected.map(bookName));

    return removed.filter((book) => {
        const name = bookName(book);

        if (settled.has(name) || !used.some((u) => u.name === name)) {
            return false;
        }
        settled.add(name);
        return true;
    });
}

// The books being reported, and the ones on file that the visitor took off the list
export default function useBookReport() {
    const {uuid} = useUserContext();
    const adoptions = useAdoptions(uuid);
    const year = useReportYear();
    const [selectedBooks, toggleSelected] = useSelectedBooks();
    const [removed, setRemoved] = React.useState<SalesforceBook[]>([]);
    const toggleBook = React.useCallback(
        (book: SalesforceBook) => {
            if (selectedBooks.includes(book)) {
                setRemoved((prev) => [...prev, book]);
            }
            toggleSelected(book);
        },
        [selectedBooks, toggleSelected]
    );
    // Not using a book in a past year says nothing about using it now
    const droppedBooks = React.useMemo(
        () => year.tense === 'past' ? [] : dropped(removed, selectedBooks, adoptions?.Books),
        [year, removed, selectedBooks, adoptions]
    );

    return {
        uuid,
        adoptions,
        year,
        selectedBooks,
        droppedBooks,
        toggleBook,
        isAnswered: selectedBooks.length + droppedBooks.length > 0
    };
}

export type BookReport = ReturnType<typeof useBookReport>;
