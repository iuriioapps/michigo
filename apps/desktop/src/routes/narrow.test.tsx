import { screen } from '@testing-library/react';
import { page } from 'vitest/browser';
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

    it('keeps the Sources Title column from being squeezed out', async () => {
        renderRoute('/projects/hoshi/sources');

        const title = await screen.findByRole('columnheader', { name: /Title/ });

        expect(title.getBoundingClientRect().width).toBeGreaterThan(150);
        // Kind goes first; the Source's own header still shows it.
        expect(screen.queryByRole('columnheader', { name: 'Kind' })).not.toBeInTheDocument();
    });

    it('leaves out the Card Queue preview and opens no word', async () => {
        renderRoute('/queue');

        await screen.findByRole('checkbox', { name: 'Select 雪' });

        expect(
            screen.queryByRole('complementary', { name: 'Card preview' })
        ).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: '雪' })).not.toBeInTheDocument();
    });
});
