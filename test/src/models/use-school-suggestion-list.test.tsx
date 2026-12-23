import React from 'react';
import {render, screen, act} from '@testing-library/preact';
import * as Sentry from '@sentry/react';
import useMatchingSchools from '~/models/use-school-suggestion-list';
import * as SFAPI from '~/models/sfapi';
import * as PostHog from '~/helpers/posthog-exceptions';

jest.mock('@sentry/react', () => ({captureException: jest.fn()}));

const reportToSentry = Sentry.captureException as jest.Mock;

describe('models/use-school-suggestion-list', () => {
    const saveFetch = global.fetch;

    function Component({searchTerm = ''}) {
        const {schools, status, isTruncated} = useMatchingSchools(searchTerm);
        const selectedSchool = schools.find((s) => s.name === searchTerm);

        return (
            <div>
                <div>{schools.length}</div>
                <div data-testid="status">{status}</div>
                <div data-testid="truncated">{String(isTruncated)}</div>
                <div data-testid="places">{schools.map((s) => s.place).join('; ')}</div>
                <div>{selectedSchool ? selectedSchool.location : ''}</div>
                <div data-testid="enrollment">
                    {selectedSchool ? `[${selectedSchool.total_school_enrollment}]` : ''}
                </div>
            </div>
        );
    }

    function stubSfapi(body: unknown) {
        return jest.spyOn(SFAPI, 'default').mockResolvedValue(body);
    }

    function expectStatus(status: string) {
        expect(screen.getByTestId('status').textContent).toBe(status);
    }

    function manySchools(count: number) {
        return Array.from({length: count}, (_, i) => ({
            id: String(i), name: `Rice School ${i}`, type: 'Other', country: 'United States'
        }));
    }

    async function settle() {
        await act(async () => {
            jest.runAllTimers();
            await new Promise<void>((resolve) => {
                jest.useRealTimers();
                setTimeout(resolve, 20);
            });
            jest.useFakeTimers();
        });
    }

    function expectNoCmsRequest(fetchSpy: jest.Mock) {
        expect(fetchSpy.mock.calls.filter(([url]) => (/\/cms\/|salesforce\/schools/).test(String(url)))).toEqual([]);
    }

    jest.useFakeTimers();

    let reportToPostHog: jest.SpyInstance;

    beforeEach(() => {
        reportToSentry.mockClear();
        reportToPostHog = jest.spyOn(PostHog, 'captureException').mockImplementation(() => undefined);
    });

    afterEach(() => {
        global.fetch = saveFetch;
        jest.restoreAllMocks();
    });

    it('fetches schools', async () => {
        render(<Component searchTerm="American" />);
        await screen.findByText(6);
    });

    it('asks sfapi with the encoded query', async () => {
        const sfApiFetch = stubSfapi({schools: []});

        render(<Component searchTerm="St. Mary's & Sons" />);
        await settle();
        expect(sfApiFetch).toHaveBeenCalledTimes(1);
        expect(sfApiFetch).toHaveBeenCalledWith('schools', '?name=st.%20mary\'s%20%26%20sons');
    });

    async function expectNoRequests(searchTerm: string) {
        global.fetch = jest.fn();

        render(<Component searchTerm={searchTerm} />);
        await settle();
        screen.getByText(0);
        expect(global.fetch).not.toHaveBeenCalled();
    }

    it('does not fetch below the minimum query length', () => expectNoRequests('Am'));

    it('does not fetch for an empty search string', () => expectNoRequests(''));

    it.each([
        ['American Career College', 'Domestic'],
        ['Inter American University of Puerto Rico, Aibonito', 'Domestic'],
        ['Tarlac Agricultural University', 'Foreign'],
        ['Payakumbuh State Agricultural Polytechnic', 'Foreign']
    ])('reports %s as %s', async (name, location) => {
        render(<Component searchTerm={name} />);
        await screen.findByText(location);
    });

    it.each([
        [12345, '[12345]'],
        [0, '[0]'],
        [null, '[]'],
        [undefined, '[]']
    ])('maps an enrollment of %s to the form value %s', async (enrollment, expected) => {
        stubSfapi({
            schools: [
                {
                    name: 'Casper College',
                    type: 'College/University (4)',
                    country: 'United States',
                    total_school_enrollment: enrollment // eslint-disable-line camelcase
                }
            ]
        });
        render(<Component searchTerm="Casper College" />);
        await settle();
        expect(screen.getByTestId('enrollment').textContent).toBe(expected);
    });

    it.each([
        [
            'a 404', 'ready',
            {ok: false, status: 404, json: () => Promise.resolve({code: 404, detail: 'No schools found.'})}
        ],
        [
            'a 429', 'error',
            {ok: false, status: 429, json: () => Promise.resolve({detail: 'Request was throttled.'})}
        ]
    ])('gives an empty list, with no report and no CMS request, for %s', async (_name, status, response) => {
        global.fetch = jest.fn().mockResolvedValue(response);
        render(<Component searchTerm="Zzzqqx" />);
        await settle();
        screen.getByText(0);
        expectStatus(status);
        expect(global.fetch).toHaveBeenCalledTimes(1);
        expectNoCmsRequest(global.fetch as jest.Mock);
        expect(reportToSentry).not.toHaveBeenCalled();
        expect(reportToPostHog).not.toHaveBeenCalled();
    });

    it('gives an empty list, and reports to both tools, when the request fails', async () => {
        global.fetch = jest.fn().mockRejectedValue(new Error('expected'));
        jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(<Component searchTerm="Casper College" />);
        await settle();
        screen.getByText(0);
        expect(global.fetch).toHaveBeenCalledTimes(1);
        expectNoCmsRequest(global.fetch as jest.Mock);
        expect(reportToSentry).toHaveBeenCalledTimes(1);
        expect(reportToPostHog).toHaveBeenCalledTimes(1);
    });

    it('reports only when sfApiFetch returns null', async () => {
        stubSfapi(null);
        render(<Component searchTerm="Casper College" />);
        await settle();
        screen.getByText(0);
        expect(reportToSentry).toHaveBeenCalledTimes(1);
        expect(reportToPostHog).toHaveBeenCalledTimes(1);
    });

    it('is loading, not empty-handed, until the answer arrives', async () => {
        stubSfapi({schools: []});
        render(<Component searchTerm="Zzzqqx" />);
        expectStatus('loading');
        await settle();
        expectStatus('ready');
    });

    it('answers a longer query from a complete answer without another request', async () => {
        const sfApiFetch = stubSfapi({schools: manySchools(3)});
        const {rerender} = render(<Component searchTerm="Rice" />);

        await settle();
        rerender(<Component searchTerm="Rice School 2" />);
        expectStatus('ready');
        screen.getByText(1);
        await settle();
        expect(sfApiFetch).toHaveBeenCalledTimes(1);
    });

    it('asks again when the shorter answer was truncated, showing known matches meanwhile', async () => {
        const sfApiFetch = stubSfapi({schools: manySchools(50)});
        const {rerender} = render(<Component searchTerm="Rice" />);

        await settle();
        expect(screen.getByTestId('truncated').textContent).toBe('true');
        rerender(<Component searchTerm="Rice School 49" />);
        expectStatus('loading');
        screen.getByText(1);
        await settle();
        expect(sfApiFetch).toHaveBeenCalledTimes(2);
    });

    it('ignores a slow answer to an earlier query', async () => {
        const resolvers: Record<string, (body: unknown) => void> = {};

        jest.spyOn(SFAPI, 'default').mockImplementation(
            (_type, query = '') => new Promise((resolve) => {resolvers[query] = resolve;})
        );
        const {rerender} = render(<Component searchTerm="Alpha" />);

        await settle();
        rerender(<Component searchTerm="Beta" />);
        await settle();
        await act(async () => resolvers['?name=beta']({schools: manySchools(2)}));
        await act(async () => resolvers['?name=alpha']({schools: manySchools(5)}));
        screen.getByText(2);
    });

    it('ignores the failure of an earlier query', async () => {
        const resolvers: Record<string, (body: unknown) => void> = {};

        jest.spyOn(SFAPI, 'default').mockImplementation(
            (_type, query = '') => new Promise((resolve) => {resolvers[query] = resolve;})
        );
        const {rerender} = render(<Component searchTerm="Alpha" />);

        await settle();
        rerender(<Component searchTerm="Beta" />);
        await act(async () => resolvers['?name=alpha'](null));
        expectStatus('loading');
    });

    it('describes where each school is', async () => {
        stubSfapi({
            schools: [
                {
                    id: '1', name: 'Houston Academy', type: 'Other',
                    country: 'United States', state: 'Alabama', city: 'Dothan'
                },
                {
                    id: '2', name: 'Houston U', type: 'Other',
                    country: 'United Kingdom', state: 'Scotland', city: 'Houston'
                },
                {id: '3', name: 'Houston V', type: 'Other', country: null}
            ]
        });
        render(<Component searchTerm="Houston" />);
        await settle();
        expect(screen.getByTestId('places').textContent).toBe(
            'Dothan, Alabama; Houston, Scotland, United Kingdom; '
        );
    });
});
