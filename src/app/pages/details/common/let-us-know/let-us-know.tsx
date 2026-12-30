import React from 'react';
import RawHTML from '~/components/jsx-helpers/raw-html';
import $ from '~/helpers/$';
import {useIntl} from 'react-intl';
import {FontAwesomeIcon, FontAwesomeIconProps} from '@fortawesome/react-fontawesome';
import {faUserPlus} from '@fortawesome/free-solid-svg-icons/faUserPlus';
import {faBook} from '@fortawesome/free-solid-svg-icons/faBook';
import {faLaptop} from '@fortawesome/free-solid-svg-icons/faLaptop';
import usePortalContext from '~/contexts/portal';
import useUserContext from '~/contexts/user';
import {schoolYearLabel} from '~/helpers/school-year';
import {useOffersAssignable, useOwnAdoption} from './use-own-adoption';
import cn from 'classnames';
import './let-us-know.scss';

function useDataStuffFor(title:string) {
    const intl = useIntl();
    const {portalPrefix} = usePortalContext();
    const [text1, text2] = [
        intl.formatMessage({id: 'letusknow.text1'}),
        intl.formatMessage({id: 'letusknow.text2'})
    ];

    if ($.isPolish(title)) {
        return {
            url1: 'https://openstax.pl/pl/newsletter',
            text1: 'Zarejestruj się,<br>aby dowiedzieć się więcej',
            url2: 'https://openstax.pl/formularz-adopcyjny',
            text2: 'Korzystasz z tej książki? Daj nam znać.'
        };
    }

    return {
        url1: `${portalPrefix}/interest?${encodeURIComponent(title)}`,
        url2: `${portalPrefix}/adoption?${encodeURIComponent(title)}`,
        text1, text2
    };
}

type IconAndTextProps = {
    icon: FontAwesomeIconProps['icon'];
    text: string;
    reverse?: boolean;
};

function IconAndText({icon, text, reverse=false}: IconAndTextProps) {
    return (
        <React.Fragment>
            <span className={cn('book-icon', {reverse})}>
                <FontAwesomeIcon icon={icon} />
            </span>
            <RawHTML Tag="span" className="text" html={text} />
        </React.Fragment>
    );
}

function ButtonWithIcon({url, ...props}: IconAndTextProps & {url: string}) {
    return (
        <a className="button-with-icon" href={url} data-analytics-link>
            <IconAndText {...props} />
        </a>
    );
}

function InterestOrAssignable({url, text}: {url: string; text: string}) {
    const intl = useIntl();
    const {hrefInPortal} = usePortalContext();

    if (useOffersAssignable()) {
        return (
            <ButtonWithIcon
                url={hrefInPortal('/assignable')}
                icon={faLaptop}
                text={intl.formatMessage({id: 'letusknow.assignable'})}
            />
        );
    }
    return <ButtonWithIcon url={url} icon={faUserPlus} text={text} />;
}

function AdoptionStatus({url, text}: {url: string; text: string}) {
    const intl = useIntl();
    const {hrefInPortal} = usePortalContext();
    const adoption = useOwnAdoption();

    if (!adoption) {
        return <ButtonWithIcon url={url} icon={faBook} text={text} reverse />;
    }

    const year = schoolYearLabel(adoption.baseYear);

    if (adoption.confirmed) {
        return (
            <div className="status-with-icon">
                <IconAndText
                    icon={faBook}
                    text={intl.formatMessage({id: 'letusknow.confirmed'}, {year})}
                    reverse
                />
            </div>
        );
    }
    return (
        <ButtonWithIcon
            url={hrefInPortal(`/renewal-form?from=book-page&year=${adoption.baseYear}`)}
            icon={faBook}
            text={intl.formatMessage({id: 'letusknow.renew'}, {year})}
            reverse
        />
    );
}

function LetUsKnow({title}: {title: string}) {
    const {url1, url2, text1, text2} = useDataStuffFor(title);

    return (
        <div className="let-us-know">
            <InterestOrAssignable url={url1} text={text1} />
            <AdoptionStatus url={url2} text={text2} />
        </div>
    );
}

export default function MaybeLetUsKnow({title}: {title?: string}) {
    const {userStatus} = useUserContext();
    // isStudent is just "logged in, not in the Faculty group", which also covers
    // instructors still awaiting verification -- they keep the buttons.
    const isStudent = userStatus?.isStudent && !userStatus.pendingVerification;

    if (!title || isStudent) {
        return null;
    }
    return (<LetUsKnow title={title} />);
}
