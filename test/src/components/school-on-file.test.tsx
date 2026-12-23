import React from 'react';
import {render, screen} from '@testing-library/preact';
import SchoolOnFile from '~/components/school-on-file/school-on-file';
import {LanguageContextProvider} from '~/contexts/language';

describe('school-on-file', () => {
    function renderSchool(school?: string) {
        render(
            <LanguageContextProvider>
                <SchoolOnFile school={school} />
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

    it('offers to add a school when there is none', () => {
        renderSchool();
        screen.getByText(/don't have a school on file/);
        screen.getByRole('link', {name: /Add it/});
    });
});
