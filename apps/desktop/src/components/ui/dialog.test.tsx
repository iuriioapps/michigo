import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './button';
import { ConfirmDialog, Dialog, DialogActions } from './dialog';

function Fixture({ open, onClose }: { open: boolean; onClose: () => void }) {
    return (
        <Dialog open={open} onClose={onClose} title="New project" closeLabel="Close">
            <DialogActions>
                <Button onClick={onClose}>Cancel</Button>
            </DialogActions>
        </Dialog>
    );
}

describe('Dialog', () => {
    it('renders nothing while closed', () => {
        render(<Fixture open={false} onClose={vi.fn<() => void>()} />);

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('names itself after its title once open', () => {
        render(<Fixture open onClose={vi.fn<() => void>()} />);

        expect(screen.getByRole('dialog', { name: 'New project' })).toBeVisible();
    });

    it('keeps the close button inside with a long name in its title', () => {
        render(
            <Dialog open onClose={vi.fn<() => void>()} title={'a'.repeat(200)} closeLabel="Close">
                Text
            </Dialog>
        );
        const dialog = screen.getByRole('dialog').getBoundingClientRect();
        const close = screen.getByRole('button', { name: 'Close' }).getBoundingClientRect();

        expect(close.right).toBeLessThan(dialog.right);
    });

    it('reports Escape and the close button as a close request', async () => {
        const onClose = vi.fn<() => void>();

        render(<Fixture open onClose={onClose} />);
        await userEvent.keyboard('{Escape}');
        await userEvent.click(screen.getByRole('button', { name: 'Close' }));

        expect(onClose).toHaveBeenCalledTimes(2);
    });
});

function Confirm({ pending, onConfirm }: { pending: boolean; onConfirm: () => void }) {
    return (
        <ConfirmDialog
            open
            onClose={vi.fn<() => void>()}
            title="Delete 14 words?"
            tone="danger"
            confirmLabel="Delete"
            pendingLabel="Deleting"
            cancelLabel="Cancel"
            onConfirm={onConfirm}
            pending={pending}
        >
            3 are Known.
        </ConfirmDialog>
    );
}

function WithCheckbox({ pending, onClose }: { pending: boolean; onClose: () => void }) {
    return (
        <ConfirmDialog
            open
            onClose={onClose}
            title="Delete 星降る森の旅人?"
            confirmLabel="Delete Project"
            cancelLabel="Cancel"
            onConfirm={vi.fn<() => void>()}
            pending={pending}
        >
            <label>
                <input type="checkbox" /> Also delete 412 words
            </label>
        </ConfirmDialog>
    );
}

describe('ConfirmDialog', () => {
    it('confirms once, and ignores a repeat while pending', async () => {
        const onConfirm = vi.fn<() => void>();
        const { rerender } = render(<Confirm pending={false} onConfirm={onConfirm} />);

        await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
        rerender(<Confirm pending onConfirm={onConfirm} />);
        // A pointer can still press an aria-disabled button; Playwright refuses to, so click in the DOM.
        screen.getByRole('button', { name: 'Deleting' }).click();

        expect(onConfirm).toHaveBeenCalledOnce();
        expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    });

    it('starts on Cancel even when the text holds a control', async () => {
        render(<WithCheckbox pending={false} onClose={vi.fn<() => void>()} />);

        await expect
            .poll(() => document.activeElement)
            .toBe(screen.getByRole('button', { name: 'Cancel' }));
        expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(/Also delete/);
    });

    it('stays open on Escape while pending', async () => {
        const onClose = vi.fn<() => void>();

        render(<WithCheckbox pending onClose={onClose} />);
        await screen.findByRole('alertdialog');
        await userEvent.keyboard('{Escape}');

        expect(onClose).not.toHaveBeenCalled();
    });
});
