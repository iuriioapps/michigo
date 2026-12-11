import { fn, screen } from 'storybook/test';

import { settled } from '@/test/settled';

import preview from '../../../.storybook/preview';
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
        await screen.findByRole('button', { name: 'Add 2 words' });
        await settled(screen.getByRole('dialog'));
    }
});

export const Unrecognized = meta.story({
    parameters: { themes: 'dark' },
    play: async ({ userEvent }) => {
        await userEvent.type(screen.getByRole('textbox', { name: 'Word or text' }), 'ぬるぽ');
        await screen.findByRole('button', { name: 'Promote and add' });
        await settled(screen.getByRole('dialog'));
    }
});

/** One word: its reading and part of speech, with no parts to tick. */
export const OneWord = meta.story({
    parameters: { themes: 'light' },
    play: async ({ userEvent }) => {
        await userEvent.type(screen.getByRole('textbox', { name: 'Word or text' }), '魔法使い');
        // One word draws its reading and part of speech in a list of terms.
        await screen.findAllByRole('definition');
        await settled(screen.getByRole('dialog'));
    }
});

/** Text typed into a list's dialog: the words go into the list too. */
export const IntoAListTyped = meta.story({
    parameters: { themes: 'dark' },
    args: { list: 'Cooking' },
    play: async ({ userEvent }) => {
        await userEvent.type(screen.getByRole('textbox', { name: 'Word or text' }), '冒険の旅');
        await screen.findByText('The words also go into the Word List Cooking.');
        await settled(screen.getByRole('dialog'));
    }
});
