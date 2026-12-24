import { screen, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it } from 'vitest';

import { readingDefaults, setReadingOptions } from '../lib/reading-options';
import { renderRoute } from '../test/render';

describe('source route', () => {
    // The options are shared for the window, so each test starts from the defaults.
    afterEach(() => {
        setReadingOptions(readingDefaults);
    });

    it('lists the unknown words beside the text in an ultrawide window', async () => {
        const user = userEvent.setup();
        const configured = { width: window.innerWidth, height: window.innerHeight };

        await page.viewport(3440, 1440);
        try {
            renderRoute('/projects/hoshi/sources/notes-1');

            const column = await screen.findByRole('complementary', { name: 'Unknown words' });
            const first = within(column).getByRole('button', { name: '魔法' });

            // Most frequent first; a word opens its detail, docked beside the column.
            expect(within(column).getAllByRole('button')[0]).toBe(first);
            await user.click(first);
            expect(await screen.findByRole('dialog', { name: 'Word detail' })).toBeVisible();
            expect(first).toHaveAttribute('aria-current', 'true');
        } finally {
            await page.viewport(configured.width, configured.height);
        }
    });

    it('keeps the unknown words out of a default window', async () => {
        renderRoute('/projects/hoshi/sources/notes-1');

        await screen.findByRole('navigation', { name: 'Source' });
        expect(
            screen.queryByRole('complementary', { name: 'Unknown words' })
        ).not.toBeInTheDocument();
    });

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

    it('returns focus to the word open now when the Word detail closes', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/notes-1');

        await user.click(await screen.findByRole('button', { name: '魔法使い' }));
        // A word left of the panel, which floats over the right of the text.
        const journey = screen.getAllByRole('button', { name: '旅' })[0];

        if (journey === undefined) {
            throw new Error('No 旅 in the text');
        }
        await user.click(journey);
        const panel = await screen.findByRole('dialog', { name: 'Word detail' });
        await user.click(within(panel).getByRole('button', { name: 'Play' }));
        await user.keyboard('{Escape}');

        await expect.poll(() => document.activeElement).toBe(journey);
    });

    it('gives the text the scheme of a dark color set and toggles marks with U', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/notes-1');

        const word = await screen.findByRole('button', { name: '魔法使い' });
        await user.click(screen.getByRole('button', { name: 'Reading options' }));
        await user.click(await screen.findByRole('radio', { name: 'Dark' }));
        await user.keyboard('{Escape}');

        // The text box itself, not the app, takes the set's scheme.
        expect(getComputedStyle(word).colorScheme).toBe('dark');
        expect(getComputedStyle(document.body).colorScheme).toBe('light dark');

        await user.keyboard('u');

        // The popover closed with Escape; it shows the new value when it opens again.
        await user.click(screen.getByRole('button', { name: 'Reading options' }));

        expect(
            await screen.findByRole('switch', { name: /Highlight unknown words/ })
        ).not.toBeChecked();
    });

    it('toggles line numbers with N and JLPT colors with J', async () => {
        const user = userEvent.setup();
        // Prose shows no line numbers until N; subtitles always number their Lines.
        renderRoute('/projects/hoshi/sources/notes-1');

        await screen.findByRole('button', { name: '魔法使い' });
        await user.keyboard('n');
        await user.keyboard('j');
        await user.click(screen.getByRole('button', { name: 'Reading options' }));

        expect(await screen.findByRole('switch', { name: /Line numbers/ })).toBeChecked();
        // Both start off, so each key turned its option on.
        expect(screen.getByRole('switch', { name: /Color by JLPT level/ })).toBeChecked();
    });

    it('grows the text with Mod and = and shrinks it with Mod and -', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/notes-1');

        const word = await screen.findByRole('button', { name: '魔法使い' });
        const size = () => Number.parseFloat(getComputedStyle(word).fontSize);
        const start = size();

        await user.keyboard('{Control>}={/Control}');
        await expect.poll(size).toBeGreaterThan(start);

        await user.keyboard('{Control>}-{/Control}{Control>}-{/Control}');
        await expect.poll(size).toBeLessThan(start);
    });

    it('renames the Source and moves it to a group from the Source menu', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/notes-1');

        await user.click(await screen.findByRole('button', { name: 'Source menu' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Rename' }));
        const title = await screen.findByRole('textbox', { name: /Name/ });
        await user.clear(title);
        await user.type(title, '旅のメモ 改');
        await user.click(screen.getByRole('button', { name: 'Save' }));
        expect(await screen.findByText('Renamed the Source')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Source menu' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Move to group' }));
        const groups = await screen.findByRole('menu', { name: 'Move to group' });
        await user.click(
            within(groups)
                .getAllByRole('menuitem')
                .find(item => item.getAttribute('aria-disabled') !== 'true')!
        );
        expect(await screen.findByText('Moved the Source')).toBeInTheDocument();
    });
});
