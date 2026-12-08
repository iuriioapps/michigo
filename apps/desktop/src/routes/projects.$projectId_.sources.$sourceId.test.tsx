import { screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../test/render';

describe('source route', () => {
    it('opens in the Reader with the Source tabs', async () => {
        renderRoute('/projects/hoshi/sources/notes-1');

        const tabs = await screen.findByRole('navigation', { name: 'Source' });

        await expect
            .poll(() => within(tabs).getByRole('link', { name: 'Reader' }))
            .toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('button', { name: '魔法使い' })).toHaveAttribute(
            'aria-description',
            expect.stringContaining('Unknown')
        );
    });

    it('opens a word in the Word detail, whose Known switch changes the mark in the text', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/notes-1');

        const word = await screen.findByRole('button', { name: '魔法使い' });
        await user.click(word);

        const panel = await screen.findByRole('dialog', { name: 'Word detail' });
        const known = within(panel).getByRole('switch', { name: 'Known' });

        expect(known).not.toBeChecked();

        await user.click(known);

        await expect
            .poll(() => word.getAttribute('aria-description') ?? '')
            .not.toContain('Unknown');
    });

    it('opens the Grammar Pattern popover from a marked pattern', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/s1e02');

        await user.click(await screen.findByRole('button', { name: 'てしまって' }));

        const popover = await screen.findByRole('dialog', { name: 'Grammar Pattern' });

        expect(within(popover).getByText('〜てしまう')).toHaveAttribute('lang', 'ja');
        expect(
            within(popover).getByRole('link', { name: 'Show in the Grammar tab' })
        ).toHaveAttribute('href', '/projects/hoshi/grammar');
    });

    it('numbers the Lines of subtitles', async () => {
        renderRoute('/projects/hoshi/sources/s1e01');

        await screen.findByRole('button', { name: '魔法使い' });

        // The fixture has seven Lines; nothing else on the page reads 7.
        expect(screen.getByText('7')).toBeInTheDocument();
    });

    it('returns to the Sources tab after Delete Source in the Source menu', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/notes-1');

        await user.click(await screen.findByRole('button', { name: 'Source menu' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Delete Source' }));
        await user.click(await screen.findByRole('button', { name: 'Delete Source' }));

        expect(await screen.findByRole('heading', { name: 'Sources', level: 2 })).toBeVisible();
    });

    it('shows the words of the Source with the Scope fixed to it', async () => {
        renderRoute('/projects/hoshi/sources/notes-1/words');

        expect(await screen.findByText('This Source')).toBeInTheDocument();
        expect(screen.getByRole('table', { name: 'Words' })).toBeInTheDocument();
    });
});
