// Salesforce closes the book's opportunity for this answer; it creates no adoption
export const NOT_USING = 'Not using';

export type ReportedBook = {
    // A Salesforce abbreviation; translations are named like `Precalc [Spanish]`
    value: string;
    students: number | null;
    baseYear: number;
    howUsing?: string;
};

// The format Salesforce reads: one entry per book per school year
export default function adoptionJson(books: ReportedBook[]) {
    return JSON.stringify({
        Books: books.map(({value, students, baseYear, howUsing}) => {
            const [, name, language] = value.match(/(.*?) *\[(.*)\]/) ?? [
                '', value, 'English'
            ];

            return {
                name,
                students,
                howUsing,
                language,
                baseYear: baseYear.toString()
            };
        })
    });
}
