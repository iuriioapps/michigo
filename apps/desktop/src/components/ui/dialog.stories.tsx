import { fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Banner } from './banner';
import { Button } from './button';
import { ConfirmDialog, Dialog, DialogActions } from './dialog';

const meta = preview.meta({
    component: Dialog,
    args: { open: true, onClose: fn(), title: 'New group', closeLabel: 'Close', children: null }
});

const form = (
    <>
        <label className="flex flex-col gap-1">
            <span className="text-sec">Name</span>
            <input
                className="h-8 rounded-md border border-input bg-card px-3 text-heading"
                defaultValue="Season 2"
            />
        </label>
        <DialogActions>
            <Button>Cancel</Button>
            <Button variant="primary">Create group</Button>
        </DialogActions>
    </>
);

export const Light = meta.story({ parameters: { themes: 'light' }, args: { children: form } });

export const Dark = meta.story({ parameters: { themes: 'dark' }, args: { children: form } });

export const Large = meta.story({
    parameters: { themes: 'light' },
    args: {
        title: 'Add Source',
        width: 'lg',
        children: (
            <DialogActions>
                <Button className="mr-auto">Choose files</Button>
                <Button>Cancel</Button>
                <Button variant="primary">Add Source</Button>
            </DialogActions>
        )
    }
});

const confirm = {
    open: true,
    onClose: fn(),
    onConfirm: fn(),
    cancelLabel: 'Cancel'
};

export const ConfirmDanger = meta.story({
    parameters: { themes: 'light' },
    render: () => (
        <ConfirmDialog
            {...confirm}
            tone="danger"
            title={
                <>
                    Delete <span lang="ja">葬送のフリーレン</span>?
                </>
            }
            confirmLabel="Delete Project"
        >
            This deletes 28 Sources and the 4 Word Lists of this Project. Your Word Bank does not
            change.
        </ConfirmDialog>
    )
});

export const ConfirmDangerDark = meta.story({
    parameters: { themes: 'dark' },
    render: () => (
        <ConfirmDialog
            {...confirm}
            tone="danger"
            title="Restore the Backup of 2026-11-01?"
            confirmLabel="Replace my data"
            disabled
        >
            <p>This replaces all current data. Michigo takes a Snapshot first.</p>
            <Banner tone="error">
                This Backup comes from a newer Michigo. Update Michigo to restore it.
            </Banner>
        </ConfirmDialog>
    )
});

export const ConfirmThreeActions = meta.story({
    parameters: { themes: 'light' },
    render: () => (
        <ConfirmDialog
            {...confirm}
            title="A global Word List “Cooking” exists"
            confirmLabel="Merge"
            actions={<Button>Rename this list</Button>}
        >
            Merge the 12 words of this list into the global list?
        </ConfirmDialog>
    )
});

export const ConfirmPending = meta.story({
    parameters: { themes: 'dark' },
    render: () => (
        <ConfirmDialog
            {...confirm}
            tone="danger"
            title="Delete 14 words?"
            confirmLabel="Delete"
            pendingLabel="Deleting"
            pending
        >
            3 are Known, 5 have your translation, 2 are Compounds.
        </ConfirmDialog>
    )
});
