import React from 'react';
import {
    PutAway,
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

// The layout stays mounted from page to page, so what was closed is kept per banner.
function useClosedBanners(bannerInfo: BannerInfo | null) {
    const [closedKeys, setClosedKeys] = React.useState<string[]>([]);
    const key = bannerInfo && cookieKey(bannerInfo);
    const ClosePutAway = React.useCallback(() => {
        const close = () => {
            if (key) {
                Cookies.set(key, 'true', {expires: 7});
                setClosedKeys((keys) => [...keys, key]);
            }
        };

        return <PutAway onClick={close} />;
    }, [key]);

    return [Boolean(key && closedKeys.includes(key)), ClosePutAway] as const;
}

export default function LowerStickyNote() {
    const bannerInfo = useBannerToShow();
    const [closed, ClosePutAway] = useClosedBanners(bannerInfo);

    if (!bannerInfo || closed) {
        return null;
    }

    return (
        <JITLoad
            importFn={() => import('./load-lsn-content.js')}
            bannerInfo={bannerInfo}
            PutAway={ClosePutAway}
        />
    );
}
