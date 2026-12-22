import { fn, screen } from 'storybook/test';

import { settled } from '@/test/settled';

import preview from '../../../.storybook/preview';
import { AnkiUpdateDialog } from './anki-update-dialog';
import { Toaster } from '@/components/ui/toast';

const meta = preview.meta({
    component: AnkiUpdateDialog,
    decorators: [Story => <Toaster>{Story()}</Toaster>],
    args: { open: true, onClose: fn() }
});

export const Light = meta.story({ parameters: { themes: 'light' } });

export const Dark = meta.story({ parameters: { themes: 'dark' } });

/** The words the rule found, after Continue. */
export const Preview = meta.story({
    parameters: { themes: 'light' },
    play: async ({ userEvent }) => {
        await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
        await screen.findByRole('table');
        await settled(screen.getByRole('dialog'));
    }
});

export const PreviewDark = meta.story({ ...Preview.input, parameters: { themes: 'dark' } });

/** Every word unticked: Mark is disabled. */
export const PreviewNoneTicked = meta.story({
    parameters: { themes: 'light' },
    play: async ({ userEvent }) => {
        await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
        for (const checkbox of await screen.findAllByRole('checkbox')) {
            await userEvent.click(checkbox);
        }
        await settled(screen.getByRole('dialog'));
    }
});
