import React from 'react';
import {
    usePutAway,
    useBannerData,
    useFilteredBanners,
    useSelectedBanner,
    type BannerInfo
} from '../shared';
import JITLoad from '~/helpers/jit-load';
import Cookies from 'js-cookie';

// Closing one donation banner closes them all. Any other banner is closed on its own.
function cookieKey({id, purpose = 'donate'}: BannerInfo) {
    return purpose === 'donate' ? 'lower-sticky-note-closed' : `lower-sticky-note-closed-${id}`;
}

function useBannerToShow() {
    const bannerData = useBannerData();
    const configs = bannerData?.bannerConfigs;
    const notDismissed = React.useMemo(
        () => configs?.filter((banner) => !Cookies.get(cookieKey(banner))),
        [configs]
    );
    const filteredBanners = useFilteredBanners(notDismissed);
    const candidates = bannerData?.mode === 'banner' ? filteredBanners : [];

    return useSelectedBanner(candidates);
}

export default function LowerStickyNote() {
    const bannerInfo = useBannerToShow();
    const [closed, PutAway] = usePutAway();

    React.useEffect(() => {
        if (closed && bannerInfo) {
            Cookies.set(cookieKey(bannerInfo), 'true', {expires: 7});
        }
    }, [closed, bannerInfo]);

    if (!bannerInfo || closed) {
        return null;
    }

    return (
        <JITLoad
            importFn={() => import('./load-lsn-content.js')}
            bannerInfo={bannerInfo}
            PutAway={PutAway as () => JSX.Element}
        />
    );
}
