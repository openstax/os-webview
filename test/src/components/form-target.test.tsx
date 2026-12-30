import React from 'react';
import {render, screen, fireEvent} from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import useFormTarget from '~/components/form-target/form-target';

function Component() {
    const {onSubmit, submitting, FormTarget} = useFormTarget(() => null);

    return (
        <>
            <FormTarget />
            <button onClick={onSubmit}>MockSubmit</button>
            <div>{submitting ? 'submitting' : 'done'}</div>
        </>
    );
}

function ChangingCallback({afterSubmit}: {afterSubmit: () => void}) {
    const {onSubmit, FormTarget} = useFormTarget(afterSubmit);

    return (
        <>
            <FormTarget />
            <button onClick={onSubmit}>MockSubmit</button>
        </>
    );
}

describe('form-target', () => {
    const user = userEvent.setup();

    it('controls the submitting cycle', async () => {
        render(<Component />);

        await user.click(screen.getByRole('button'));
        screen.findByText('submitting');
        document.getElementById('form-target')?.onload?.({} as Event);
        screen.findByText('done');
    });

    it('keeps the iframe, and calls the latest callback, when the callback changes', async () => {
        const first = jest.fn();
        const latest = jest.fn();
        const {rerender} = render(<ChangingCallback afterSubmit={first} />);
        const iframe = document.getElementById('form-target') as HTMLIFrameElement;

        await user.click(screen.getByRole('button'));
        rerender(<ChangingCallback afterSubmit={latest} />);
        expect(document.getElementById('form-target')).toBe(iframe);
        fireEvent.load(iframe);
        expect(first).not.toHaveBeenCalled();
        expect(latest).toHaveBeenCalledTimes(1);
    });
});
