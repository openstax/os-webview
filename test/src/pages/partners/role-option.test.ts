/* eslint-disable camelcase */
import {describe, it, expect} from '@jest/globals';
import roleOption from '~/pages/partners/partner-details/info-request-form/role-option';

const roles = [
    {id: 1, display_name: 'Higher Education Instructor', salesforce_name: 'Instructor', level: 'higher_ed'},
    {id: 2, display_name: 'K12 Teacher', salesforce_name: 'Instructor', level: 'k12'},
    {id: 3, display_name: 'Librarian', salesforce_name: 'Librarian', level: ''}
];

function preselected(accountRole?: string, schoolType?: string) {
    return roles
        .map((role) => roleOption(role, {role: accountRole, schoolType}))
        .filter((option) => 'selected' in option)
        .map(({label}) => label);
}

describe('partner form role options', () => {
    it.each([
        ['instructor', 'high_school', ['K12 Teacher']],
        ['instructor', 'college', ['Higher Education Instructor']],
        ['instructor', 'other_school_type', []],
        ['instructor', undefined, []],
        ['librarian', 'college', ['Librarian']],
        [undefined, undefined, []]
    ])('for %s at %s preselects %j', (role, schoolType, expected) => {
        expect(preselected(role, schoolType)).toEqual(expected);
    });

    it('matches a role without a level by its label, as before the CMS sent levels', () => {
        const role = {id: 4, display_name: 'Instructor', salesforce_name: 'Instructor'};

        expect(roleOption(role, {role: 'instructor'})).toHaveProperty('selected', true);
    });
});
