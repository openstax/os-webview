import React from 'react';
import RawHTML from '~/components/jsx-helpers/raw-html';
import LoaderPage from '~/components/jsx-helpers/loader-page';
import useLanguageContext from '~/contexts/language';
import useUserContext from '~/contexts/user';
import {interpolateHtml, interpolateText, lookupIn} from '~/helpers/merge-tags';

import './form-header.scss';

type UserStatus = ReturnType<typeof useUserContext>['userStatus'];

function pickField(
    data: Record<string, string>,
    prefix: string,
    suffix: string,
    isLoggedIn: boolean
) {
    const override = isLoggedIn ? data[`${prefix}LoggedIn${suffix}`] : '';

    return override || data[`${prefix}${suffix}`] || '';
}

/* eslint-disable camelcase */
function buildReplacements(userStatus: UserStatus | undefined) {
    const status = userStatus ?? ({} as Partial<UserStatus>);

    return {
        first_name: status.firstName || '',
        last_name: status.lastName || '',
        school: status.school || ''
    };
}
/* eslint-enable camelcase */

function FormHeader({
    data,
    prefix
}: {
    data: Record<string, string>;
    prefix: string;
}) {
    const {userStatus, isLoggedIn} = useUserContext();
    const heading = pickField(data, prefix, 'IntroHeading', isLoggedIn);
    const description = pickField(data, prefix, 'IntroDescription', isLoggedIn);
    const lookup = React.useMemo(() => lookupIn(buildReplacements(userStatus)), [userStatus]);

    return (
        <div className="form-header">
            <div className="text-content subhead">
                <h1>{interpolateText(heading, lookup)}</h1>
                <RawHTML Tag="span" html={interpolateHtml(description, lookup)} />
            </div>
        </div>
    );
}

export const formHeadingsSlug = (language: string) => `pages/form-headings?locale=${language}`;

export default function FormHeaderLoader({prefix}: {prefix: string}) {
    const {language} = useLanguageContext();

    return <LoaderPage slug={formHeadingsSlug(language)} Child={FormHeader} props={{prefix}} />;
}
