export type Book = {
    id: number;
    book_state: string;
    cover_url: string;
    salesforce_abbreviation: string;
    salesforce_name: string;
    slug: string;
    subjects: string[];
    title: string;
    content_warning_text: string;
    assignable_book?: boolean;
    kindle_link?: string;
    has_faculty_resources?: boolean;
    has_student_resources?: boolean;

};

const statesToInclude = ['live', 'new_edition_available', 'coming_soon'];

export const filterLiveBooks = (entry: Book) =>
    statesToInclude.includes(entry.book_state);

function bookToSalesforceBook(book: Book) {
    return {
        text: book.salesforce_name,
        title: book.title,
        value: book.salesforce_abbreviation,
        comingSoon: book.book_state === 'coming_soon',
        subjects: book.subjects,
        coverUrl: book.cover_url,
        assignable: Boolean(book.assignable_book)
    };
}

export type SalesforceBook = Omit<ReturnType<typeof bookToSalesforceBook>, 'assignable'> & {
    assignable?: boolean;
    searchableTitles?: string[];
};

export function salesforceTitles(books: Book[]) {
    const titlesByAbbreviation = new Map<string, SalesforceBook>();

    books.filter(filterLiveBooks).forEach((book) => {
        const abbrev = book.salesforce_abbreviation;

        if (!abbrev) {
            return;
        }

        const existing = titlesByAbbreviation.get(abbrev);

        if (existing) {
            existing.assignable ||= Boolean(book.assignable_book);
            existing.searchableTitles = [
                ...(existing.searchableTitles ?? [existing.title]),
                book.title
            ];
        } else {
            titlesByAbbreviation.set(abbrev, bookToSalesforceBook(book));
        }
    });

    return [...titlesByAbbreviation.values()].sort((a, b) =>
        a.text < b.text ? -1 : 1
    );
}

// Each translation is its own title, named like `Precalc [Spanish]`
export function editionsUsed(titles: SalesforceBook[], name: string, languages: string[] = []) {
    const values = languages.map((l) => l === 'English' ? name : `${name} [${l}]`);
    const editions = titles.filter(({value}) => values.includes(value));

    return editions.length > 0 ? editions : titles.filter(({value}) => value === name);
}

export function subjects(sfTitles: SalesforceBook[]) {
    return sfTitles
        .reduce<string[]>((a, b) => a.concat(b.subjects), [])
        .reduce<string[]>((a, b) => (a.includes(b) ? a : a.concat(b)), []);
}
