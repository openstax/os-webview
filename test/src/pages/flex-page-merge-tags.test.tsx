/* eslint-disable camelcase */
import React from 'react';
import {render, screen} from '@testing-library/preact';
import {describe, it, expect, beforeEach} from '@jest/globals';
import {act} from 'preact/test-utils';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import FlexPage from '~/pages/flex-page/flex-page';
import mergeBody, {tagsIn} from '~/pages/flex-page/merge-body';
import {USER_WAIT_MS} from '~/pages/flex-page/use-merged-body';
import {rememberSubmittedContact, forgetSubmittedContact, getSubmittedContact} from '~/models/submitted-contact';
import {lookupIn} from '~/helpers/merge-tags';

/* eslint-disable @typescript-eslint/no-explicit-any */

let mockUser: any;
let mockAudience: string[] | undefined;

jest.mock('~/contexts/user', () => ({
    __esModule: true,
    default: () => mockUser
}));
jest.mock('~/contexts/language', () => ({
    __esModule: true,
    default: () => ({language: 'en'})
}));
jest.mock('~/contexts/portal', () => ({
    __esModule: true,
    default: () => ({rewriteLinks: () => undefined})
}));
jest.mock('~/helpers/use-audience-conditions', () => ({
    __esModule: true,
    default: () => mockAudience
}));

const account = {firstName: 'Ada', lastName: 'Lovelace', school: 'Texas A&M'};
const loaded = (userStatus: object = account) => ({userStatus, userLoaded: true});
const loading = {userStatus: {}, userLoaded: false};

const text = (value: string, id = 't') => ({id, type: 'text', value});

function page(body: unknown[], state?: unknown) {
    return (
        <MemoryRouter initialEntries={[{pathname: '/thanks', state}]}>
            <FlexPage data={{body: body as any, schoolData: null}} />
        </MemoryRouter>
    );
}

const content = () => document.querySelector('main')?.textContent;

function submit(fields: Record<string, string>) {
    const form = document.createElement('form');

    Object.entries(fields).forEach(([name, value]) => {
        const input = document.createElement('input');

        input.name = name;
        input.value = value;
        form.appendChild(input);
    });
    rememberSubmittedContact(form);
}

describe('flex page merge tags', () => {
    beforeAll(() => {
        const el = document.createElement('meta');

        el.setAttribute('name', 'description');
        document.head.appendChild(el);
    });
    beforeEach(() => {
        mockUser = loaded();
        mockAudience = [];
        forgetSubmittedContact();
    });

    it('fills name, school and books', () => {
        render(page(
            [text('<p>{{first_name}} {{last_name}}, {{school}}: {{books}}</p>')],
            {bookTitles: ['Biology', 'Physics', 'Calculus']}
        ));
        expect(content()).toBe('Ada Lovelace, Texas A&M: Biology, Physics, and Calculus');
    });

    it.each([
        ['no state', undefined],
        ['no book list', {confirmation: true}],
        ['an empty list', {bookTitles: []}],
        ['a list of non-strings', {bookTitles: ['Biology', 3]}],
        ['a string', {bookTitles: 'Biology'}]
    ])('uses the fallback for books with %s', (_, state) => {
        render(page([text('{{books|your book}}')], state));
        expect(content()).toBe('your book');
    });

    it('joins titles itself without Intl.ListFormat', () => {
        const {ListFormat} = Intl as any;

        (Intl as any).ListFormat = undefined;
        render(page([text('{{books}}')], {bookTitles: ['Biology', 'Physics']}));
        expect(content()).toBe('Biology, Physics');
        (Intl as any).ListFormat = ListFormat;
    });

    it('never turns submitted books into markup', () => {
        render(page([text('<p>{{books}}</p>')], {bookTitles: ['"><img src=x onerror=alert(1)>']}));
        expect(document.querySelector('main img')).toBeNull();
        expect(content()).toBe('"><img src=x onerror=alert(1)>');
    });

    it('prefers what was just submitted, then the account, then the fallback', () => {
        mockUser = loaded({firstName: 'Ada', school: 'Rice'});
        submit({first_name: '  Grace ', school: '   '});
        render(page([text('{{first_name}} {{school}} {{last_name|friend}}')], {confirmation: true}));
        expect(content()).toBe('Grace Rice friend');
    });

    it('goes by the account on pages the form did not lead to', () => {
        submit({first_name: 'Grace', school: 'Rice'});
        render(page([text('{{first_name}} {{school}}')]));
        expect(content()).toBe('Ada Texas A&M');
    });

    it('shows the fallback for a visitor with no account details', () => {
        mockUser = {userLoaded: true};
        render(page([text('Hi {{first_name|there}}')]));
        expect(content()).toBe('Hi there');
    });

    it('holds the page until the account is known', () => {
        mockUser = loading;
        const view = render(page([text('Hi {{first_name|there}}')]));

        expect(content()).not.toContain('Hi');
        mockUser = loaded();
        view.rerender(page([text('Hi {{first_name|there}}')]));
        expect(content()).toBe('Hi Ada');
    });

    it('shows fallbacks if the account never loads', () => {
        jest.useFakeTimers();
        mockUser = loading;
        render(page([text('Hi {{first_name|there}}')]));
        act(() => {
            jest.advanceTimersByTime(USER_WAIT_MS);
        });
        expect(content()).toBe('Hi there');
        jest.useRealTimers();
    });

    it('does not wait when the submitted values cover the page', () => {
        mockUser = loading;
        submit({first_name: 'Grace'});
        render(page([text('Hi {{first_name}}, {{books|books}}')], {confirmation: true}));
        expect(content()).toBe('Hi Grace, books');
    });

    it('does not wait on a page without tags', () => {
        mockUser = loading;
        render(page([text('Plain'), {id: 'h', type: 'html', value: '<p>{{first_name}}</p>'}]));
        expect(content()).toBe('Plain{{first_name}}');
    });

    it('returns a body without tags as the same object', () => {
        const body = [text('plain { braces }'), {id: 'h', type: 'html', value: '{{first_name}}'}];

        expect(tagsIn(body).size).toBe(0);
        expect(mergeBody(body, lookupIn({}))).toBe(body);
    });

    it('fills the fields readers see and skips links, ids, html and settings', () => {
        const link = {text: '{{n}}', ariaLabel: '{{n}}', target: {type: 'external', value: '/{{n}}'}};
        const body = [
            {id: 's', type: 'section', value: {
                content: [
                    text('<a href="/{{n}}">{{n}}</a>'),
                    {id: 'q', type: 'quote', value: {content: '<p>{{n}}</p>', name: '{{n}}', config: []}},
                    {id: 'c', type: 'cta_block', value: {description: '{{n}}', actions: [link], config: []}},
                    {id: 'tb', type: 'table', value: {
                        caption: '{{n}}',
                        rows: [{cells: [{content: '{{n}}', cta: [link]}]}],
                        config: [{type: 'empty_message', value: '{{n}}'}, {type: 'id', value: '{{n}}'}]
                    }},
                    {id: 'a', type: 'accordion', value: {items: [{id: '{{n}}', header: '{{n}}', content: '{{n}}'}]}}
                ],
                config: [{type: 'id', value: '{{n}}'}]
            }},
            {id: 'f', type: 'faq', value: [{id: 'f1', value: {
                question: '{{n}}', slug: '{{n}}', answer: '{{n}}',
                content: [text('{{n}}'), {id: 'i', type: 'image', value: {alt_text: 'x'}}]
            }}]},
            {id: 'h', type: 'html', value: '{{n}}'},
            {id: 'u', type: 'unknown', value: '{{n}}'},
            {id: 'e', type: 'text'},
            {id: 'broken', type: 'cards_block', value: null},
            {id: 'empty', type: 'cards_block', value: {cards: null}}
        ];
        const filled = JSON.stringify(mergeBody(body, lookupIn({n: 'Z'})));
        const kept = filled.match(/[^"]{0,20}\{\{n\}\}/g);

        expect(kept).toHaveLength(9);
        expect(filled.match(/Z/g)).toHaveLength(16);
    });

    it('ignores form values that are not strings', () => {
        const form = document.createElement('form');
        const file = document.createElement('input');

        file.type = 'file';
        file.name = 'first_name';
        form.appendChild(file);
        rememberSubmittedContact(form);
        expect(getSubmittedContact()).toEqual({first_name: '', last_name: '', school: ''});
    });
});

function section(condition: string | undefined, value: string) {
    const config = condition ? [{type: 'rendering_condition', value: condition}] : [];

    return {id: value, type: 'section', value: {content: [text(value, `${value}-t`)], config}};
}

describe('flex page form conditions', () => {
    const body = [
        section(undefined, 'always '),
        section('level:k12', 'k12 '),
        section('level:higher_ed,book:assignable', 'assignable '),
        section('role:instructor', 'instructor ')
    ];

    beforeEach(() => {
        mockUser = loaded();
        mockAudience = ['role:anonymous'];
    });

    it('shows sections for the answers kept in router state, as after a reload', () => {
        render(page(body, {conditions: ['level:k12', 'book:assignable']}));
        expect(content()).toBe('always k12 assignable ');
    });

    it('shows only form sections while the audience is loading', () => {
        mockAudience = undefined;
        const state = {conditions: ['level:k12']};
        const view = render(page(body, state));

        expect(content()).toBe('always k12 ');
        mockAudience = ['role:instructor'];
        view.rerender(page(body, state));
        expect(content()).toBe('always k12 instructor ');
    });

    it.each([
        ['no state', undefined],
        ['no list', {conditions: 'level:k12'}],
        ['an empty list', {conditions: []}],
        ['account slugs', {conditions: ['role:instructor', 'status:verified', 3]}]
    ])('is unchanged with %s', (_, state) => {
        render(page(body, state));
        expect(content()).toBe('always ');
    });
});
