import React from 'react';
import {render, screen, fireEvent} from '@testing-library/preact';
import FormInput from '~/components/form-input/form-input';
import userEvent from '@testing-library/user-event';

describe('components/form-input', () => {
    const user = userEvent.setup();

    it('handles various key-downs', async () => {
        render(
            <FormInput
                label="label"
                inputProps={{}}
                longLabel="this is a long label"
            />
        );
        const input = screen.getByRole('textbox');

        fireEvent.keyDown(input, {key: ' '});
        fireEvent.keyDown(input, {key: 'Escape'});
        input.focus();
        await user.keyboard('Rice');
    });
    it('reports changes and keeps the typed value', async () => {
        const onChange = jest.fn();

        render(<FormInput label="label" inputProps={{value: 'on', onChange}} />);
        const input = screen.getByRole<HTMLInputElement>('textbox');

        await user.type(input, 'e');
        expect(input.value).toBe('one');
        expect(onChange).toHaveBeenCalled();
    });
    it('keeps the same id across renders', async () => {
        render(<FormInput label="label" inputProps={{}} />);
        const input = screen.getByRole('textbox');
        const {id} = input;

        await user.type(input, 'abc');
        expect(input.id).toBe(id);
    });
});
