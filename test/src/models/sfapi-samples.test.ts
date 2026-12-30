import sampleResponse from '~/models/sfapi-samples';

const mockFetch = jest.fn();

global.fetch = mockFetch;

describe('models/sfapi-samples', () => {
    const saveEnv = process.env.NODE_ENV;

    function setEnv(value?: string) {
        Object.defineProperty(process.env, 'NODE_ENV', {value, configurable: true, writable: true, enumerable: true});
    }

    beforeEach(() => mockFetch.mockReset());
    afterEach(() => {
        setEnv(saveEnv);
        jest.useRealTimers();
    });

    it('answers sfApiFetch in development without a request', async () => {
        const {default: sfApiFetch} = await import('~/models/sfapi');

        setEnv('development');
        expect(await sfApiFetch('schools', '?name=community')).toEqual({
            schools: [expect.objectContaining({name: 'Sample Community College'})]
        });
        expect(mockFetch).not.toHaveBeenCalled();
    });
    it('is not used in production', async () => {
        const {default: sfApiFetch} = await import('~/models/sfapi');

        mockFetch.mockResolvedValue({json: () => ({schools: []})});
        setEnv('production');
        expect(await sfApiFetch('schools', '?name=community')).toEqual({schools: []});
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });
    it.each([
        ['2027-06-30T12:00:00', 2026],
        ['2027-07-01T12:00:00', 2027]
    ])('offers a renewal for the school year on %s', (now, year) => {
        jest.useFakeTimers().setSystemTime(new Date(now));

        expect(sampleResponse('adoptions/renewal-status')).toMatchObject({
            eligible: true,
            base_year: year, // eslint-disable-line camelcase
            prior_base_year: year - 1 // eslint-disable-line camelcase
        });
        expect(sampleResponse('personalization')).toMatchObject({
            v: 1,
            segments: expect.arrayContaining(['role:instructor', 'adopter:renewal_due']),
            adoption: {state: 'renewal_due', base_year: year} // eslint-disable-line camelcase
        });
    });
    it('answers a school search with no match the way sfapi does', () => {
        expect(sampleResponse('schools?name=zzz')).toMatchObject({code: 404});
        expect(sampleResponse('schools')).toMatchObject({schools: expect.any(Array)});
    });
    it.each([
        ['state.example.edu', 1],
        ['district.example.edu', 2]
    ])('finds the schools at %s', (domain, count) => {
        expect(sampleResponse(`schools?domain=${domain}`)).toMatchObject({
            schools: Array.from({length: count}, () => expect.any(Object))
        });
        expect(sampleResponse('schools?domain=gmail.com')).toMatchObject({code: 404});
    });
    it('gives impact numbers for any book', () => {
        expect(sampleResponse('impact/books?name=College%20Algebra')).toMatchObject({
            books: [{name: 'College Algebra', adoptions: expect.any(Number)}]
        });
    });
    it('warns about an endpoint with no sample', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation();

        expect(sampleResponse('thing')).toBeNull();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('thing'));
        warn.mockRestore();
    });
});
