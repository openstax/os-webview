import React from 'react';
import {useLocation} from 'react-router-dom';
import useUserContext from '~/contexts/user';
import RenewalContent, {isFormPage} from './renewal-content';
import useRenewalOffer from './use-renewal-offer';
import {isSnoozed, snoozeForNow} from './snooze';
import type {QueuedItemType} from './queue';

export default function useAdoptionMicrosurveyContent(): [boolean, QueuedItemType] {
    const offer = useRenewalOffer();
    const {uuid} = useUserContext();
    const {pathname} = useLocation();
    const onFormPage = isFormPage(pathname);
    const ready = Boolean(offer && !onFormPage && !isSnoozed(offer.uuid));
    const AdoptionContent = React.useCallback<QueuedItemType>(
        ({onDone}) => <RenewalContent offer={offer!} onDone={onDone} />,
        [offer]
    );

    React.useEffect(() => {
        if (uuid && onFormPage && !isSnoozed(uuid)) {
            snoozeForNow(uuid);
        }
    }, [uuid, onFormPage]);

    return [ready, AdoptionContent];
}
