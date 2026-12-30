import {describe, it, expect} from '@jest/globals';
import {formConditions, formConditionsFromState, submissionProperties, withAnswers} from '~/helpers/form-conditions';
import {salesforceTitles, type Book, type SalesforceBook} from '~/helpers/books';

/* eslint-disable camelcase */

function form(fields: Record<string, string>) {
    const element = document.createElement('form');

    Object.entries(fields).forEach(([name, value]) => {
        const input = document.createElement('input');

        input.name = name;
        input.value = value;
        element.appendChild(input);
    });
    return element;
}

const books = (...flags: Array<boolean | undefined>) => flags.map((assignable) => ({assignable})) as SalesforceBook[];

describe('form conditions', () => {
    it.each([
        ['High School', 'level:k12'],
        ['K-12 School', 'level:k12'],
        ['Home School', 'level:k12'],
        ['high_school', 'level:k12'],
        ['k12_school', 'level:k12'],
        ['home_school', 'level:k12'],
        ['College/University (4)', 'level:higher_ed'],
        ['Technical/Community College (2)', 'level:higher_ed'],
        ['Career School/For-Profit (2)', 'level:higher_ed'],
        ['college', 'level:higher_ed']
    ])('reads the level from a %s school', (type, level) => {
        expect(formConditions(form({position: 'Faculty', school_type: type}), [])).toEqual([level]);
    });

    it.each([
        ['K12', 'college', 'level:k12'],
        ['Home School Teacher', 'college', 'level:k12'],
        ['Higher Education', 'high_school', 'level:higher_ed']
    ])('lets the role %s outrank a %s school', (position, type, level) => {
        expect(formConditions(form({position, school_type: type}), [])).toEqual([level]);
    });

    it('claims no level it cannot tell', () => {
        expect(formConditions(form({position: 'Instructor', school_type: 'Other'}), [])).toEqual([]);
        expect(formConditions(form({}), [])).toEqual([]);
    });

    it('flags any assignable selection', () => {
        expect(formConditions(form({}), books(false, true))).toEqual(['book:assignable']);
        expect(formConditions(form({}), books(false, undefined))).toEqual([]);
    });

    it.each([
        [['role:instructor', 'level:higher_ed'], ['level:k12'], ['role:instructor', 'level:k12']],
        [['role:instructor', 'level:higher_ed'], ['book:assignable'],
            ['role:instructor', 'level:higher_ed', 'book:assignable']],
        [undefined, ['level:k12'], ['level:k12']]
    ])('adds to %j the answers %j', (audience, answered, expected) => {
        expect(withAnswers(audience, answered)).toEqual(expected);
    });

    it('accepts only form slugs from state', () => {
        expect(formConditionsFromState({conditions: ['role:instructor', 'book:assignable', 'level:k12']}))
            .toEqual(['level:k12', 'book:assignable']);
        expect(formConditionsFromState(null)).toEqual([]);
    });

    it.each([
        [true, false, true],
        [false, true, true],
        [false, false, false]
    ])('merges editions flagged %s and %s', (first, second, expected) => {
        const edition = (assignable_book: boolean) => ({
            book_state: 'live', salesforce_abbreviation: 'A', salesforce_name: 'A', title: 'A', assignable_book
        }) as Book;

        expect(salesforceTitles([edition(first), edition(second)])[0].assignable).toBe(expected);
    });

    it.each([
        ['k12', 'Higher Education', 'college', 'level:k12'],
        ['higher_ed', 'K12', 'high_school', 'level:higher_ed'],
        ['', 'K12', 'college', 'level:k12'],
        [undefined, 'Instructor', 'college', 'level:higher_ed'],
        ['other', 'Instructor', 'high_school', 'level:k12']
    ])('takes a role level of %j before position %s and a %s school', (roleLevel, position, type, level) => {
        expect(formConditions(form({position, school_type: type}), [], roleLevel)).toEqual([level]);
    });

    it.each([
        [['level:k12', 'book:assignable'], 'k12', true],
        [['level:higher_ed'], 'higher_ed', false],
        [[], 'unknown', false]
    ])('describes %j for analytics', (conditions, level, assignable) => {
        expect(submissionProperties(conditions, 'Instructor', true))
            .toEqual({level, assignable_book: assignable, role: 'Instructor', signed_in: true});
    });
});
