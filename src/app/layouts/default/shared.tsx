import React, {useState} from 'react';
import {useLocation} from 'react-router-dom';
import {enroll} from '@openstax/experiments';
import cmsFetch from '~/helpers/cms-fetch';
import useAudienceConditions from '~/helpers/use-audience-conditions';
import usePersonalization from '~/contexts/personalization';
import {useDataFromPromise} from '~/helpers/page-data-utils';
import PutAway from '~/components/put-away/put-away';
import './shared.scss';

export type BannerInfo = {
    id: number;
    name: string;
    html_message: string;
    link_text: string | null;
    link_url: string | null;
    banner_thumbnail?: string;
    is_active: boolean;
    start_date: string | null;
    end_date: string | null;
    context_filter: string;
    url_pattern: string | null;
    audience?: string;
    purpose?: 'donate' | 'adoption' | 'announcement';
};

type EmergencyDataRaw = {
    emergency_expires: string | null;
    emergency_content: string;
};

export type BannerDataWithEmergency = EmergencyDataRaw & {
    bannerConfigs: BannerInfo[];
    mode: 'emergency' | 'banner' | null;
};

export {PutAway};

export function usePutAway(): [boolean, () => JSX.Element] {
    const [closed, setClosed] = useState(false);

    return [closed, () => <PutAway onClick={() => setClosed(true)} />];
}

// eslint-disable-next-line complexity
function getMode(
    bannerData: (EmergencyDataRaw & {bannerConfigs: BannerInfo[]}) | null
): 'emergency' | 'banner' | null {
    if (!bannerData) {
        return null;
    }

    const expireDate = new Date(bannerData.emergency_expires ?? 0);
    const useEmergency =
        bannerData.emergency_expires && Date.now() < expireDate.getTime();

    if (useEmergency) {
        return 'emergency';
    }

    if (bannerData.bannerConfigs?.length > 0) {
        return 'banner';
    }

    return null;
}

export function useBannerData(): BannerDataWithEmergency | null {
    const bannerDataPromise = React.useMemo(
        () => Promise.all([
            cmsFetch('emergency/'),
            cmsFetch('donations/sitebanner/')
        ])
        .then(([ed, bannerConfigs]: [EmergencyDataRaw, BannerInfo[]]) => ({
            ...ed,
            bannerConfigs
        })),
        []
    );
    const bannerData = useDataFromPromise(bannerDataPromise) ?? null;
    const mode = getMode(bannerData);

    return React.useMemo(
        () => bannerData ? ({mode, ...bannerData}) : null,
        [mode, bannerData]
    );
}

/* eslint-disable camelcase */
const contextMatchers: Record<string, (pathname: string) => boolean> = {
    all: () => true,
    homepage: (p) => p === '/',
    subjects: (p) => p.startsWith('/subjects'),
    book_details: (p) => p.startsWith('/details/books/'),
    blog: (p) => p.startsWith('/blog')
};
/* eslint-enable camelcase */

function bannerMatchesPath(banner: BannerInfo, pathname: string): boolean {
    if (banner.context_filter === 'url_pattern') {
        const pattern = banner.url_pattern;

        if (!pattern) {
            return false;
        }
        try {
            return new RegExp(`^${pattern}$`).test(pathname);
        } catch {
            return false;
        }
    }
    return contextMatchers[banner.context_filter]?.(pathname) ?? false;
}

function scopeRank({context_filter: scope}: BannerInfo) {
    if (scope === 'url_pattern') {
        return 2;
    }
    return scope === 'all' ? 0 : 1;
}

function mostSpecific(banners: BannerInfo[]) {
    const highest = Math.max(...banners.map(scopeRank));

    return banners.filter((banner) => scopeRank(banner) === highest);
}

// A banner aimed at the visitor beats the ones for everyone. While the audience is
// loading, a page with any aimed banner shows none, so that one never replaces another.
function bannersForAudience(banners: BannerInfo[], active: string[] | undefined) {
    const aimed = banners.filter(({audience}) => audience);

    if (aimed.length === 0) {
        return banners;
    }
    if (!active) {
        return [];
    }
    const matching = aimed.filter(({audience}) => active.includes(audience as string));

    return matching.length > 0 ? matching : banners.filter(({audience}) => !audience);
}

// Segments kept from an earlier page can change when the fresh response arrives, which
// would swap the banner. Only a response has `generated_at`.
function useSettledAudience() {
    const {status, data} = usePersonalization();
    const active = useAudienceConditions();

    return status === 'ready' && !data?.generated_at ? undefined : active;
}

export function useFilteredBanners(
    bannerConfigs: BannerInfo[] | null | undefined
): BannerInfo[] {
    const {pathname} = useLocation();
    const active = useSettledAudience();

    return React.useMemo(() => {
        if (!bannerConfigs?.length) {
            return [];
        }

        const onThisPage = bannerConfigs.filter((banner) => bannerMatchesPath(banner, pathname));

        return mostSpecific(bannersForAudience(onThisPage, active));
    }, [bannerConfigs, pathname, active]);
}

export function useSelectedBanner(
    filteredBanners: BannerInfo[]
): BannerInfo | null {
    return React.useMemo(() => {
        if (!filteredBanners.length) {
            return null;
        }

        if (filteredBanners.length === 1) {
            return filteredBanners[0];
        }

        const variants = filteredBanners.map((banner) => ({
            name: banner.name,
            banner
        }));

        return enroll({
            name: 'Site Banner Campaign',
            variants
        }).banner;
    }, [filteredBanners]);
}
