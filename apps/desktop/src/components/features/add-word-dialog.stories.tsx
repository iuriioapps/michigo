import type { TextPart } from '@michigo/core/schemas';
import { fn, screen } from 'storybook/test';

import { Dialog } from '@/components/ui/dialog';
import { settled } from '@/test/settled';

import preview from '../../../.storybook/preview';
import { AddWordForm } from './add-word-dialog';

const adventure: TextPart = {
    kind: 'word',
    text: '冒険',
    reading: 'ぼうけん',
    partOfSpeech: 'noun'
};
const several: TextPart[] = [
    adventure,
    { kind: 'word', text: 'の', reading: 'の', partOfSpeech: 'particle' },
    { kind: 'userWord', text: '魔法使い', reading: '' },
    { kind: 'unrecognized', text: 'ぬるぽ', reading: '' }
];

/** The form of the dialog, which asks main for the parts. */
const meta = preview.meta({
    component: AddWordForm,
    args: {
        onTextChange: fn(),
        onClose: fn(),
        onAdd: fn(async () => undefined),
        parts: [],
        isCurrent: true
    },
    decorators: [
        Story => (
            <Dialog open onClose={() => undefined} title="Add word" width="md">
                <Story />
            </Dialog>
        )
    ],
    play: async ({ args, userEvent }) => {
        const field = screen.getByRole('textbox', { name: 'Word or text' });

        await userEvent.type(field, args.parts?.map(({ text }) => text).join('') || 'magic');
        await settled(screen.getByRole('dialog'));
    }
});

export const Empty = meta.story({
    parameters: { themes: 'light' },
    play: async () => {
        await settled(screen.getByRole('dialog'));
    }
});

export const NoJapanese = meta.story({ parameters: { themes: 'dark' } });

/** One word: its reading and part of speech, with no parts to tick. */
export const OneWord = meta.story({
    parameters: { themes: 'light' },
    args: { parts: [adventure] }
});

/** Particles, words of the learner and Unrecognized pieces start without a tick. */
export const SeveralParts = meta.story({
    parameters: { themes: 'light' },
    args: { parts: several }
});

export const IntoAList = meta.story({
    parameters: { themes: 'dark' },
    args: { parts: several, list: 'Cooking' }
});

export const Unrecognized = meta.story({
    parameters: { themes: 'dark' },
    args: { parts: several.slice(-1) }
});

/** The tokenizer reads a long Source meanwhile. */
export const Looking = meta.story({
    parameters: { themes: 'dark' },
    args: { isCurrent: false, isLooking: true }
});

export const Adding = meta.story({
    parameters: { themes: 'light' },
    args: { parts: [adventure], pending: true }
});

export const Failed = meta.story({
    parameters: { themes: 'dark' },
    args: { failure: 'tokenizer.stopped' }
});
