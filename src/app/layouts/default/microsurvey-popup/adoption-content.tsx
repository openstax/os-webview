import React from 'react';
import {useLocation} from 'react-router-dom';
import RenewalContent, {isFormPage} from './renewal-content';
import useRenewalOffer from './use-renewal-offer';
import {isSnoozed, snoozeForNow} from './snooze';
import type {QueuedItemType} from './queue';

export default function useAdoptionMicrosurveyContent(): [boolean, QueuedItemType] {
    const offer = useRenewalOffer();
    const {pathname} = useLocation();
    const onFormPage = isFormPage(pathname);
    const ready = Boolean(offer) && !onFormPage && !isSnoozed();
    const AdoptionContent = React.useCallback<QueuedItemType>(
        ({onDone}) => <RenewalContent offer={offer!} onDone={onDone} />,
        [offer]
    );

    React.useEffect(() => {
        if (onFormPage && !isSnoozed()) {
            snoozeForNow();
        }
    }, [onFormPage]);

    return [ready, AdoptionContent];
}
