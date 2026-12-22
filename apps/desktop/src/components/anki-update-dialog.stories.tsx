import { fn } from 'storybook/test';

import preview from '../../.storybook/preview';
import { AnkiUpdateDialog } from './anki-update-dialog';
import { Toaster } from './ui/toast';

const meta = preview.meta({
    component: AnkiUpdateDialog,
    decorators: [Story => <Toaster>{Story()}</Toaster>],
    args: { open: true, onClose: fn() }
});

export const Light = meta.story({ parameters: { themes: 'light' } });

export const Dark = meta.story({ parameters: { themes: 'dark' } });
