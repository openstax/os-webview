import React from 'react';
import {render, screen} from '@testing-library/preact';
import '@testing-library/jest-dom';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import * as S from '~/layouts/default/shared';
import LowerStickyNote from '~/layouts/default/lower-sticky-note/lower-sticky-note';
import userEvent from '@testing-library/user-event';
import {Link} from 'react-router-dom';
import bannerData from '~/../../test/src/data/sticky-data';
import Cookies from 'js-cookie';
import * as AC from '~/helpers/use-audience-conditions';

jest.mock('@openstax/experiments', () => ({
    enroll: jest.fn(({variants}) => variants[0])
}));

jest.mock('~/helpers/jit-load', () => ({
    __esModule: true,
    default: ({bannerInfo, PutAway}: {bannerInfo: {name: string}; PutAway: () => JSX.Element}) => (
        <div role="banner" data-testid="lsn">
            <PutAway />
            <span>{bannerInfo.name}</span>
        </div>
    )
}));

describe('lower-sticky-note', () => {
    const user = userEvent.setup();

    afterEach(() => {
        Cookies.remove('lower-sticky-note-closed');
        Cookies.remove('lower-sticky-note-closed-7');
        jest.restoreAllMocks();
    });

    it('renders the selected banner and closes, persisting dismissal to a cookie', async () => {
        jest.spyOn(S, 'useBannerData').mockReturnValue(bannerData);
        render(<MemoryRouter initialEntries={['/']}><LowerStickyNote /></MemoryRouter>);
        screen.getByTestId('lsn');

        await user.click(await screen.findByRole('button', {name: 'dismiss'}));
        expect(screen.queryByTestId('lsn')).toBeNull();
        expect(Cookies.get('lower-sticky-note-closed')).toBe('true');
    });

    it('stays hidden when the dismissal cookie is already set', () => {
        Cookies.set('lower-sticky-note-closed', 'true');
        jest.spyOn(S, 'useBannerData').mockReturnValue(bannerData);
        render(<MemoryRouter initialEntries={['/']}><LowerStickyNote /></MemoryRouter>);
        expect(screen.queryByTestId('lsn')).toBeNull();
    });

    describe('with a donation banner and a renewal banner for the visitor', () => {
        const show = () => {
            const [donation] = bannerData.bannerConfigs;

            jest.spyOn(S, 'useBannerData').mockReturnValue({
                ...bannerData,
                bannerConfigs: [
                    {...donation, name: 'Donate'},
                    {...donation, id: 7, name: 'Renew', purpose: 'adoption', audience: 'role:anonymous'}
                ]
            });
            return render(<MemoryRouter initialEntries={['/']}><LowerStickyNote /></MemoryRouter>);
        };

        beforeEach(() => {
            jest.spyOn(AC, 'default').mockReturnValue(['role:anonymous']);
        });

        it('still shows the renewal one after donation banners were closed', () => {
            Cookies.set('lower-sticky-note-closed', 'true');
            show();
            screen.getByText('Renew');
        });

        it('goes back to the donation one on the next load once the renewal one is closed', async () => {
            const {unmount} = show();

            screen.getByText('Renew');
            await user.click(screen.getByRole('button', {name: 'dismiss'}));
            expect(screen.queryByTestId('lsn')).toBeNull();
            expect(Cookies.get('lower-sticky-note-closed')).toBeUndefined();

            unmount();
            show();
            screen.getByText('Donate');
        });
    });

    describe('moving between pages that have their own banners', () => {
        const [banner] = bannerData.bannerConfigs;
        /* eslint-disable camelcase */
        const donate = {...banner, name: 'Donate', context_filter: 'subjects'};
        const renew = {
            ...banner, id: 7, name: 'Renew', purpose: 'adoption' as const, context_filter: 'blog'
        };
        /* eslint-enable camelcase */

        const showAt = (path: string) => {
            jest.spyOn(S, 'useBannerData').mockReturnValue({
                ...bannerData,
                bannerConfigs: [donate, renew]
            });
            render(
                <MemoryRouter initialEntries={[path]}>
                    <LowerStickyNote />
                    <Link to="/subjects">subjects</Link>
                    <Link to="/blog">blog</Link>
                </MemoryRouter>
            );
        };
        const dismiss = () => user.click(screen.getByRole('button', {name: 'dismiss'}));
        const goTo = (name: string) => user.click(screen.getByRole('link', {name}));

        it('still shows the donation banner after another banner is closed', async () => {
            showAt('/blog');
            await dismiss();
            await goTo('subjects');
            screen.getByText('Donate');
            expect(Cookies.get('lower-sticky-note-closed')).toBeUndefined();
        });

        it('still shows another banner after the donation banner is closed', async () => {
            showAt('/subjects');
            await dismiss();
            await goTo('blog');
            screen.getByText('Renew');
            expect(Cookies.get('lower-sticky-note-closed-7')).toBeUndefined();
        });

        it('keeps each closed banner closed', async () => {
            showAt('/blog');
            await dismiss();
            await goTo('subjects');
            await dismiss();
            await goTo('blog');
            expect(screen.queryByTestId('lsn')).toBeNull();
            await goTo('subjects');
            expect(screen.queryByTestId('lsn')).toBeNull();
        });
    });

    it('renders nothing in emergency mode', () => {
        jest.spyOn(S, 'useBannerData').mockReturnValue({...bannerData, mode: 'emergency'});
        render(<MemoryRouter initialEntries={['/']}><LowerStickyNote /></MemoryRouter>);
        expect(screen.queryByTestId('lsn')).toBeNull();
    });

    it('renders nothing when no banner matches current path', () => {
        jest.spyOn(S, 'useBannerData').mockReturnValue({
            ...bannerData,
            bannerConfigs: [
                {...bannerData.bannerConfigs[0], 'context_filter': 'blog'}
            ]
        });
        render(<MemoryRouter initialEntries={['/']}><LowerStickyNote /></MemoryRouter>);
        expect(screen.queryByTestId('lsn')).toBeNull();
    });

    it('does not enroll in the experiment when mode is emergency', () => {
        // eslint-disable-next-line global-require, @typescript-eslint/no-require-imports
        const {enroll} = require('@openstax/experiments');

        (enroll as jest.Mock).mockClear();
        jest.spyOn(S, 'useBannerData').mockReturnValue({
            ...bannerData,
            mode: 'emergency',
            bannerConfigs: [
                bannerData.bannerConfigs[0],
                {...bannerData.bannerConfigs[0], id: 2, name: 'Second'}
            ]
        });
        render(<MemoryRouter initialEntries={['/']}><LowerStickyNote /></MemoryRouter>);
        expect(enroll).not.toHaveBeenCalled();
    });
});
