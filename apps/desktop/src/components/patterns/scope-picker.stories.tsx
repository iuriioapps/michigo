import { expect, screen, waitFor } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { ScopePicker } from './scope-picker';
import type { ScopeTree } from './scope-picker';

const tree: ScopeTree = {
    id: 'project',
    count: 4812,
    groups: [
        {
            id: 'season-1',
            name: 'Season 1',
            sources: [
                { id: 'chapter-1', title: '第1話', lang: 'ja', count: 655 },
                { id: 'chapter-2', title: '第2話', lang: 'ja', count: 702 }
            ]
        }
    ],
    ungrouped: [{ id: 'special', title: '特別編', lang: 'ja', count: 318 }]
};

const words = (count: number) => `${count.toLocaleString('en')} words`;
const patterns = (count: number) => `${count.toLocaleString('en')} Patterns`;

const meta = preview.meta({
    component: ScopePicker,
    args: { scope: { tree, value: 'project' }, formatCount: words }
});

export const WholeProject = meta.story();

export const OneSource = meta.story({ args: { scope: { tree, value: 'chapter-2' } } });

export const FixedToSource = meta.story({ args: { scope: 'source' } });

export const OpenGrammar = meta.story({
    parameters: { themes: 'light' },
    args: { formatCount: patterns },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: /Scope/ }));
        // Wait for the enter transition, so the snapshot and axe see the menu at full opacity.
        await waitFor(async () => {
            await expect(await screen.findByRole('menu', { name: 'Scope' })).toBeVisible();
        });
    }
});

export const OpenGrammarDark = meta.story({
    ...OpenGrammar.input,
    parameters: { themes: 'dark' }
});
