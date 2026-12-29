import React from 'react';
import {FormattedMessage} from 'react-intl';
import settings from '~/helpers/window-settings';
import './school-on-file.scss';

// The school is changed in Accounts, not here: Salesforce files an adoption under
// the school on the person's Contact and ignores the one a form sends.
function ReviewNote({school, requestedSchool}: {school?: string; requestedSchool?: string | null}) {
    if (!requestedSchool || requestedSchool === school) {
        return <FormattedMessage id="school-on-file.review" />;
    }

    return (
        <FormattedMessage
            id={school ? 'school-on-file.pending' : 'school-on-file.pending-none'}
            values={{requested: <b>{requestedSchool}</b>, school}}
        />
    );
}

export default function SchoolOnFile({
    school,
    requestedSchool
}: {
    school?: string;
    requestedSchool?: string | null;
}) {
    return (
        <div className="school-on-file">
            {school ? (
                <FormattedMessage id="school-on-file.current" values={{school: <b>{school}</b>}} />
            ) : (
                <FormattedMessage id="school-on-file.none" />
            )}
            {' '}
            <a href={`${settings().accountHref}/profile`} target="_blank" rel="noreferrer">
                {school ? (
                    <FormattedMessage id="school-on-file.change" />
                ) : (
                    <FormattedMessage id="school-on-file.add" />
                )}
            </a>
            <div className="review-note">
                <ReviewNote school={school} requestedSchool={requestedSchool} />
            </div>
        </div>
    );
}
