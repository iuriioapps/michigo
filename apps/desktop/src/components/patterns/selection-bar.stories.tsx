import { expect, fn, screen, waitFor } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { SelectionBar, type SelectionAction } from './selection-bar';

const wordActions: SelectionAction[] = [
    { kind: 'markKnown' },
    { kind: 'addToWordList' },
    { kind: 'addToNames' },
    { kind: 'addToStopwords' },
    { kind: 'addToCardQueue', toAdd: 1 },
    { kind: 'delete' }
];

const ankiOff = wordActions.map(action =>
    action.kind === 'addToCardQueue'
        ? { kind: action.kind, disabledReason: 'Turn on Anki in Settings to use the Card Queue.' }
        : action
);

const meta = preview.meta({
    component: SelectionBar,
    args: { count: 3, actions: wordActions, onAction: fn() }
});

/** Some words selected in a word view. */
export const Selected = meta.story();

/** Select all: every word that matches, with Clear selection. */
export const AllMatching = meta.story({
    args: { count: 1061, allMatching: true, onClearSelection: fn() }
});

/** A narrow window: the actions wrap. */
export const Narrow = meta.story({
    decorators: [Story => <div className="w-[600px]">{Story()}</div>]
});

/** A Word List offers fewer actions. */
export const WordList = meta.story({
    args: {
        count: 2,
        actions: [{ kind: 'markKnown' }, { kind: 'removeFromList' }, { kind: 'makeGlobal' }]
    }
});

/** Anki off: Add to Card Queue is disabled, and its tooltip says why. */
export const AnkiOff = meta.story({
    parameters: { themes: 'light' },
    args: { actions: ankiOff },
    play: async ({ canvas, userEvent }) => {
        await userEvent.hover(canvas.getByRole('button', { name: 'Add to Card Queue' }));
        // The popup opens after the hover delay, beside the reason the button already names.
        await waitFor(
            () =>
                expect(
                    screen.getAllByText('Turn on Anki in Settings to use the Card Queue.')
                ).toHaveLength(2),
            { timeout: 2000 }
        );
    }
});

export const AnkiOffDark = meta.story({ ...AnkiOff.input, parameters: { themes: 'dark' } });
