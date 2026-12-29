import React from 'react';
import {describe, it, expect} from '@jest/globals';
import {render, screen, fireEvent} from '@testing-library/preact';
import MemoryRouter from '~/../../test/helpers/future-memory-router';
import SearchBar from '~/components/search-bar/search-bar';
import * as PostHog from '~/helpers/posthog';

describe('search-bar', () => {
    const searchFor = jest.fn();
    let input: HTMLInputElement;

    beforeEach(() => {
        render(
            <MemoryRouter initialEntries={['/selector?Calculus']}>
                <SearchBar searchFor={searchFor} amongWhat='things' />
            </MemoryRouter>
        );
        input = screen.getByRole('textbox');
        searchFor.mockReset();
    });


    it('handles search input and submits on enter', () => {
        fireEvent.input(input, {target: {value: 'education'}});

        fireEvent.keyDown(input, {
            key: 'Enter'
        });
        expect(searchFor).toBeCalled();
    });
    it('ignores non-Enter', () => {
        fireEvent.keyDown(input, {
            key: 'a'
        });
        expect(searchFor).not.toBeCalled();
    });
    it('handles clear button', () => {
        const clear = screen.getAllByRole('button').find((el) => el.getAttribute('aria-label') === 'clear search');

        fireEvent.input(input, {target: {value: 'education'}});
        expect(input.value).toBe('education');
        expect(clear).toBeTruthy();
        fireEvent.click(clear as HTMLButtonElement);
        expect(input.value).toBe('');
    });
    it('handles search button click', () => {
        const searchButton = screen.getAllByRole('button').find((el) => el.getAttribute('aria-label') === 'search');

        fireEvent.input(input, {target: {value: 'biology'}});
        fireEvent.click(searchButton as HTMLButtonElement);
        expect(searchFor).toHaveBeenCalled();
    });
    it('records a content search with what was searched, from Enter and the button', () => {
        const captureEvent = jest.spyOn(PostHog, 'captureEvent').mockImplementation(() => undefined);
        const searchButton = screen.getAllByRole('button').find((el) => el.getAttribute('aria-label') === 'search');

        fireEvent.input(input, {target: {value: 'biology'}});
        fireEvent.keyDown(input, {key: 'Enter'});
        fireEvent.click(searchButton as HTMLButtonElement);
        expect(captureEvent).toHaveBeenCalledTimes(2);
        expect(captureEvent).toHaveBeenCalledWith(
            'content_search_performed',
            {search_query: 'biology', content_type: 'things'}
        );
        captureEvent.mockRestore();
    });
});
