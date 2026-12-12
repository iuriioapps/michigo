import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../i18n';
import { NameDialog } from './name-dialog';

function renderDialog(initialName?: string) {
    const onSubmit = vi.fn<(name: string) => void>();
    const onClose = vi.fn<() => void>();
    render(
        <NameDialog
            open
            onClose={onClose}
            title="Rename group"
            initialName={initialName}
            submitLabel="Save"
            onSubmit={onSubmit}
        />
    );

    return { onSubmit, onClose };
}

describe('NameDialog', () => {
    it('starts from the current name and submits the new one trimmed, then closes', async () => {
        const { onSubmit, onClose } = renderDialog('Season 1');
        const field = screen.getByRole('textbox', { name: 'Name' });

        expect(field).toHaveValue('Season 1');

        await userEvent.clear(field);
        await userEvent.type(field, '  Season 2  ');
        await userEvent.click(screen.getByRole('button', { name: 'Save' }));

        expect(onSubmit).toHaveBeenCalledWith('Season 2');
        expect(onClose).toHaveBeenCalledOnce();
    });

    it('refuses a name of only spaces, from the button and from Enter', async () => {
        const { onSubmit } = renderDialog();
        const field = screen.getByRole('textbox', { name: 'Name' });

        await userEvent.type(field, '   ');

        expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

        await userEvent.keyboard('{Enter}');

        expect(onSubmit).not.toHaveBeenCalled();
    });
});
