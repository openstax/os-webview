import React from 'react';
import TrackingParameters from '~/components/tracking-parameters/tracking-parameters';

// Hidden inputs for the renewal form handler. The form adds its own `adoption_json`.
export default function RenewalFields({email, uuid, source, trackingUrl, books}: {
    email?: string;
    uuid?: string;
    source: string;
    trackingUrl?: string;
    books: string[];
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
                name="subject_interest"
                value={books.join(';')}
            />
        </React.Fragment>
    );
}
