import { screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '@/test/render';

async function openWords() {
    renderRoute('/projects/hoshi/words');

    return screen.findByRole('table', { name: 'Words' });
}

describe('word view', () => {
    it('opens a word in the side panel and returns focus to it on Escape', async () => {
        const user = userEvent.setup();
        const table = await openWords();
        const word = within(table).getByRole('button', { name: '雪' });

        await user.click(word);

        const panel = await screen.findByRole('dialog', { name: 'Word detail' });

        expect(within(panel).getByText('snow')).toBeInTheDocument();

        await user.keyboard('{Escape}');

        await expect.poll(() => document.activeElement).toBe(word);
        expect(screen.queryByRole('dialog', { name: 'Word detail' })).not.toBeInTheDocument();
    });

    it('marks the selected words Known, which moves them out of Unknown', async () => {
        const user = userEvent.setup();
        await openWords();

        await user.click(screen.getByRole('checkbox', { name: 'Select 雪' }));
        await user.click(screen.getByRole('button', { name: 'Mark Known' }));

        await expect.poll(() => screen.queryByRole('button', { name: '雪' })).toBeNull();
    });

    it('filters by JLPT level through a pill', async () => {
        const user = userEvent.setup();
        await openWords();

        await user.click(screen.getByRole('button', { name: 'Filter' }));
        await user.click(await screen.findByRole('menuitem', { name: 'JLPT level' }));
        await user.click(await screen.findByRole('menuitemcheckbox', { name: /N1/ }));
        await user.keyboard('{Escape}');

        const table = screen.getByRole('table', { name: 'Words' });

        await expect.poll(() => within(table).queryByRole('button', { name: '魔法' })).toBeNull();
        expect(within(table).getByRole('button', { name: '杖' })).toBeInTheDocument();
    });

    it('opens on Gap words from Show Gap words in the coverage details', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources');

        await user.click(await screen.findByRole('button', { name: /Show the details/ }));
        await user.click(await screen.findByRole('button', { name: 'Show Gap words' }));

        expect(await screen.findByRole('radio', { name: /Gap words/ })).toBeChecked();
    });
});
