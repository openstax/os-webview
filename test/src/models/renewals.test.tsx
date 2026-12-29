import React from 'react';
import {render, screen, waitFor} from '@testing-library/preact';
import useAdoptions, {lastCounts} from '~/models/renewals';
import * as FC from '~/helpers/page-data-utils';
import * as SFAPI from '~/models/sfapi';

describe('models/renewals', () => {
    const books = [
        {name: 'Precalc', students: 30},
        {name: 'Biology', students: 12}
    ];
    let mockCms: jest.SpyInstance;
    let mockSfapi: jest.SpyInstance;

    function Component({uuid = ''}) {
        const adoptions = useAdoptions(uuid);

        return <div>{adoptions ? JSON.stringify(adoptions.Books) : 'loading'}</div>;
    }

    beforeEach(() => {
        mockCms = jest.spyOn(FC, 'fetchFromCMS').mockResolvedValue({Books: books});
        mockSfapi = jest.spyOn(SFAPI, 'default').mockResolvedValue(null);
    });
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('adds the languages sfapi has for each book', async () => {
        mockSfapi.mockResolvedValue({
            books: [{name: 'Precalc', languages: ['English', 'Spanish']}]
        });
        render(<Component uuid='1234' />);
        await screen.findByText(JSON.stringify([
            {...books[0], languages: ['English', 'Spanish']},
            books[1]
        ]));
        expect(mockSfapi).toHaveBeenCalledWith(
            'adoptions/renewal-status', '', {withCredentials: true}
        );
    });
    it('still returns the books when sfapi fails or has no contact', async () => {
        const {unmount} = render(<Component uuid='1234' />);

        await screen.findByText(JSON.stringify(books));
        unmount();
        mockSfapi.mockResolvedValue({code: 404, detail: 'No contact found.'});
        render(<Component uuid='1234' />);
        await screen.findByText(JSON.stringify(books));
    });
    it('returns no books when the CMS fails', async () => {
        mockCms.mockResolvedValue({error: 'failed'});
        render(<Component uuid='1234' />);
        await screen.findByText('[]');
    });
    it('fetches nothing without a uuid', async () => {
        render(<Component />);
        await waitFor(() => screen.getByText('loading'));
        expect(mockCms).not.toHaveBeenCalled();
        expect(mockSfapi).not.toHaveBeenCalled();
    });
    describe('years on file', () => {
        function Years() {
            return <div>{`years: ${useAdoptions('1234')?.yearsOnFile}`}</div>;
        }

        it.each([
            [{base_year: 2026, prior_base_year: 2024, reason: 'confirmed_prior_not_current'}, '2024'],
            [{base_year: 2026, prior_base_year: 2025, reason: 'already_confirmed_current'}, '2025,2026'],
            [{base_year: 2026, prior_base_year: null, reason: 'already_confirmed_current'}, '2026'],
            [{code: 404, detail: 'No contact found.'}, ''],
            [{code: 401, detail: 'Not logged in.'}, 'undefined'],
            [null, 'undefined']
        ])('reads %j', async (status, years) => {
            mockSfapi.mockResolvedValue(status);
            render(<Years />);
            await waitFor(() => expect(document.body.textContent).toBe(`years: ${years}`));
        });
    });
    it('gives each edition the count for its book', () => {
        expect(lastCounts({Books: [
            {name: 'Precalc', students: 30, languages: ['English', 'Spanish']},
            {name: 'Biology', students: 12}
        ]})).toEqual({Precalc: 30, 'Precalc [Spanish]': 30, Biology: 12});
    });
});
