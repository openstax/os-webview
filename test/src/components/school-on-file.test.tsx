import React from 'react';
import {render, screen} from '@testing-library/preact';
import SchoolOnFile from '~/components/school-on-file/school-on-file';
import {LanguageContextProvider} from '~/contexts/language';

describe('school-on-file', () => {
    function renderSchool(school?: string, requestedSchool?: string | null) {
        render(
            <LanguageContextProvider>
                <SchoolOnFile school={school} requestedSchool={requestedSchool} />
            </LanguageContextProvider>
        );
    }

    it('names the school and links to the account profile in a new tab', () => {
        renderSchool('Rice University');
        screen.getByText('Rice University');
        const link = screen.getByRole<HTMLAnchorElement>('link', {name: /Not your school/});

        expect(link.href).toMatch(/\/profile$/);
        expect(link.target).toBe('_blank');
    });

    it('keeps the general review line when nothing is pending', () => {
        renderSchool('Rice University', 'Rice University');
        screen.getByText(/may need to review a school change/);
        expect(screen.queryByText(/waiting for review/)).toBeNull();
    });

    it('shows the pending change and where adoptions go meanwhile', () => {
        renderSchool('Rice University', 'Texas Tech');
        screen.getByText('Texas Tech');
        screen.getByText(/is waiting for review\. Until it's approved, adoptions you report go to Rice University\./);
        expect(screen.queryByText(/may need to review/)).toBeNull();
    });

    it('shows the pending change when there is no current school', () => {
        renderSchool(undefined, 'Texas Tech');
        screen.getByText('Texas Tech');
        screen.getByText(/is waiting for review\.$/);
    });

    it('offers to add a school when there is none', () => {
        renderSchool();
        screen.getByText(/don't have a school on file/);
        screen.getByRole('link', {name: /Add it/});
    });
});
