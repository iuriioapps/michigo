import { fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Button } from './button';
import { Dialog, DialogBody, DialogFooter } from './dialog';

const meta = preview.meta({
    component: Dialog,
    args: {
        open: true,
        onClose: fn(),
        title: 'Delete 葬送のフリーレン?',
        children: (
            <>
                <DialogBody>The Project and its 28 Sources are removed.</DialogBody>
                <DialogFooter>
                    <Button variant="outline">Cancel</Button>
                    <Button>Delete</Button>
                </DialogFooter>
            </>
        )
    }
});

export const Light = meta.story({ parameters: { themes: 'light' } });

export const Dark = meta.story({ parameters: { themes: 'dark' } });
