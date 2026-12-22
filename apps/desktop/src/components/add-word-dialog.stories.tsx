import { fn, screen } from 'storybook/test';

import preview from '../../.storybook/preview';
import { AddWordDialog } from './add-word-dialog';

const meta = preview.meta({
    component: AddWordDialog,
    args: { open: true, onClose: fn(), onAdd: fn() }
});

export const Empty = meta.story({ parameters: { themes: 'light' } });

export const IntoAList = meta.story({ parameters: { themes: 'dark' }, args: { list: 'Cooking' } });

export const SeveralParts = meta.story({
    parameters: { themes: 'light' },
    play: async ({ userEvent }) => {
        await userEvent.type(screen.getByRole('textbox', { name: 'Word or text' }), '冒険の旅');
    }
});

export const Unrecognized = meta.story({
    parameters: { themes: 'dark' },
    play: async ({ userEvent }) => {
        await userEvent.type(screen.getByRole('textbox', { name: 'Word or text' }), 'ぬるぽ');
    }
});
