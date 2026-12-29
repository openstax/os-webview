import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import BookTagsMultiselect, {
    BookTagsContextProvider
} from '~/components/multiselect/book-tags/book-tags';

// The toggle ignores a second call within 125ms, which typing in a test hits
jest.mock('lodash/throttle', () => (fn: unknown) => fn);

describe('book-tags', () => {
    const user = userEvent.setup();

    it('filters, selects, and removes books', async () => {
        render(
            <BookTagsContextProvider maxSelections={5}>
                <BookTagsMultiselect oneField name="books" />
            </BookTagsContextProvider>
        );
        const filter = screen.getByPlaceholderText('Filter titles');

        await user.click(filter);
        await user.type(filter, 'mat');

        const option = () => screen.getAllByRole('option')[1];
        const isSelected = () => option().getAttribute('aria-selected');

        await screen.findAllByRole('option');
        fireEvent.keyDown(option(), {key: ' '});
        await waitFor(() => expect(isSelected()).toBe('true'));
        fireEvent.keyDown(option(), {key: ' '});
        await waitFor(() => expect(isSelected()).toBe('false'));
        fireEvent.click(option());
        fireEvent.click(await screen.findByRole('button', {name: 'remove'}));
        await waitFor(() => expect(screen.queryByRole('button', {name: 'remove'})).toBeNull());
        await user.clear(filter);
        await user.type(filter, 'mat');
        await screen.findAllByRole('option');
        fireEvent.keyDown(option(), {key: 'Escape'});
        await waitFor(() => expect(screen.queryAllByRole('option')).toHaveLength(0));
    });
});
