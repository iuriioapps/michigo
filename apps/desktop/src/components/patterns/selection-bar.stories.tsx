import { expect, fn, screen, waitFor } from 'storybook/test';

import * as Menu from '@/components/ui/menu';

import preview from '../../../.storybook/preview';
import { SelectionBar } from './selection-bar';

const wordListMenu = (
    <Menu.Popup aria-label="Word Lists">
        <Menu.Item>Starfall episode 1</Menu.Item>
        <Menu.Item>Magic terms</Menu.Item>
    </Menu.Popup>
);

const meta = preview.meta({
    component: SelectionBar,
    args: {
        count: 3,
        onMarkKnown: fn(),
        wordListMenu,
        onAddToNames: fn(),
        onAddToStopwords: fn(),
        onAddToCardQueue: fn(),
        cardQueueToAdd: 1,
        onDelete: fn()
    }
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
        wordListMenu: undefined,
        onAddToNames: undefined,
        onAddToStopwords: undefined,
        onAddToCardQueue: undefined,
        cardQueueToAdd: undefined,
        onDelete: undefined,
        onRemoveFromList: fn(),
        onMakeGlobal: fn()
    }
});

/** An action is running: every action is disabled until it ends. */
export const Pending = meta.story({ args: { pending: true } });

/** Anki off: Add to Card Queue is disabled, and its tooltip says why. */
export const AnkiOff = meta.story({
    parameters: { themes: 'light' },
    args: {
        cardQueueToAdd: undefined,
        disabledReasons: { addToCardQueue: 'Turn on Anki in Settings to use the Card Queue.' }
    },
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

/** Add to Word List opens the menu the feature passes in. */
export const WordListMenuOpen = meta.story({
    parameters: { themes: 'light' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Add to Word List' }));
        const menu = await screen.findByRole('menu', { name: 'Word Lists' });
        await waitFor(() => expect(menu).toBeVisible());
    }
});

export const WordListMenuOpenDark = meta.story({
    ...WordListMenuOpen.input,
    parameters: { themes: 'dark' }
});
