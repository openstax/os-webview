import React from 'react';
import TrackingParameters from '~/components/tracking-parameters/tracking-parameters';

export type ReportedBook = {
    name: string;
    students: number | null;
};

function adoptionJson(books: ReportedBook[], years: string[]) {
    return JSON.stringify({
        Books: years.flatMap((year) =>
            books.map(({name, students}) => {
                const match = name.match(/(.*?) *\[(.*)\]/);
                const [title, language] = match ? match.slice(1) : [name, 'English'];

                return {name: title, students, language, baseYear: year};
            })
        )
    });
}

// The hidden inputs the renewal form handler expects, whichever form posts to it
export default function RenewalFields({email, uuid, source, trackingUrl, books, years}: {
    email?: string;
    uuid?: string;
    source: string;
    trackingUrl?: string;
    books: ReportedBook[];
    years: string[];
}) {
    return (
        <React.Fragment>
            <TrackingParameters source={source} url={trackingUrl} />
            <input type="hidden" name="email" value={email} />
            <input
                type="hidden"
                name="renewal_date"
                value={new Date(Date.now()).toLocaleDateString()}
            />
            <input type="hidden" name="accounts_uuid" value={uuid} />
            <input
                type="hidden"
                name="adoption_json"
                value={adoptionJson(books, years)}
            />
            <input
                type="hidden"
                name="subject_interest"
                value={books.map((b) => b.name).join(';')}
            />
        </React.Fragment>
    );
}
