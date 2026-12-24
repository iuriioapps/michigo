import { screen, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { renderRoute } from '../test/render';

// A 900 by 700 window, the smallest the layouts are drawn for.
describe('a narrow window', () => {
    // The configured size, put back after each test.
    const configured = { width: window.innerWidth, height: window.innerHeight };

    beforeEach(async () => {
        await page.viewport(900, 700);
    });

    afterEach(async () => {
        await page.viewport(configured.width, configured.height);
    });

    it('keeps the key word columns at their minimum width', async () => {
        renderRoute('/words');

        expect(await screen.findByRole('columnheader', { name: /Reading/ })).toBeVisible();
        expect(screen.queryByRole('columnheader', { name: /Freq/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('columnheader', { name: /Word Lists/ })).not.toBeInTheDocument();

        // Below its minimum width the table scrolls instead of squeezing Reading and Meaning.
        const table = screen.getByRole('columnheader', { name: /Reading/ }).closest('table');

        expect(table?.getBoundingClientRect().width).toBeGreaterThanOrEqual(560);
    });

    it('keeps words in reach at 200% zoom', async () => {
        // The CSS pixels of the window that the app opens with.
        await page.viewport(550, 375);
        renderRoute('/projects/hoshi/words');

        const word = await screen.findByRole('button', { name: '魔法' });
        const box = word.closest('table')?.parentElement;

        expect(box?.clientHeight).toBeGreaterThan(200);
        word.scrollIntoView();
        await expect
            .element(page.getByRole('button', { name: '魔法', exact: true }))
            .toBeInViewport();
    });

    it.each([
        ['/projects/hoshi/sources', 'Menu for Season 1'],
        ['/projects/hoshi/settings', 'Delete Project']
    ])('keeps the controls of %s in reach at double zoom', async (path, name) => {
        await page.viewport(450, 300);
        renderRoute(path);

        const control = await screen.findByRole('button', { name });
        control.scrollIntoView({ block: 'center', inline: 'center' });

        // On top at its own place, so a click reaches it.
        const { x, y, width, height } = control.getBoundingClientRect();
        expect(control.contains(document.elementFromPoint(x + width / 2, y + height / 2))).toBe(
            true
        );
    });

    it('keeps a few lines of the Reader visible at double zoom', async () => {
        await page.viewport(450, 300);
        renderRoute('/projects/hoshi/sources/notes-1');

        const word = (await screen.findAllByRole('button', { name: '魔法使い' }))[0];

        await expect
            .poll(() => word?.closest('.overflow-y-auto')?.clientHeight)
            .toBeGreaterThan(250);
    });

    it('puts a Settings section below its nav at double zoom', async () => {
        // The width that the open sidebar leaves.
        await page.viewport(450, 300);
        renderRoute('/settings/general');

        const heading = (await screen.findAllByRole('heading', { level: 2 }))[0];
        const nav = screen.getByRole('navigation', { name: /section/i });

        expect(heading?.getBoundingClientRect().top).toBeGreaterThan(
            nav.getBoundingClientRect().bottom
        );
        expect(heading?.closest('section')?.clientWidth).toBeGreaterThan(120);
    });

    it('keeps the Sources Title column from being squeezed out', async () => {
        renderRoute('/projects/hoshi/sources');

        const title = await screen.findByRole('columnheader', { name: /Title/ });

        expect(title.getBoundingClientRect().width).toBeGreaterThan(150);
        // Kind goes first; the Source's own header still shows it.
        expect(screen.queryByRole('columnheader', { name: 'Kind' })).not.toBeInTheDocument();
    });

    it('opens the Card Queue preview over the table on demand, and closes it to the word', async () => {
        const user = userEvent.setup();
        renderRoute('/queue');

        const word = await screen.findByRole('button', { name: '冒険' });

        // No room beside the table, so nothing shows until a word asks for it.
        expect(
            screen.queryByRole('complementary', { name: 'Card preview' })
        ).not.toBeInTheDocument();
        expect(screen.queryByRole('dialog', { name: 'Card preview' })).not.toBeInTheDocument();

        await user.click(word);

        const panel = await screen.findByRole('dialog', { name: 'Card preview' });

        expect(within(panel).getByTitle('Card preview of 冒険')).toBeVisible();
        expect(word).toHaveAttribute('aria-current', 'true');

        // Focus starts on the heading, not in the frame, so Escape reaches the panel.
        await user.keyboard('{Escape}');

        await expect.poll(() => document.activeElement).toBe(word);
    });
});
