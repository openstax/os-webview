import React from 'react';
import {FormattedMessage} from 'react-intl';
import settings from '~/helpers/window-settings';
import './school-on-file.scss';

// The school is changed in Accounts, not here: Salesforce files an adoption under
// the school on the person's Contact and ignores the one a form sends.
export default function SchoolOnFile({school}: {school?: string}) {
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
                <FormattedMessage id="school-on-file.review" />
            </div>
        </div>
    );
}
