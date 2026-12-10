import { act, screen, waitFor, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setAnkiStatus } from '../fake/anki-status';
import { renderRoute } from '../test/render';

describe('Card Queue', () => {
    afterEach(() => {
        vi.useRealTimers();
        setAnkiStatus('connected');
    });

    it('previews the card a word opens, in the chosen format', async () => {
        const user = userEvent.setup();
        renderRoute('/queue');

        await user.click(await screen.findByRole('button', { name: '冒険' }));

        const preview = screen.getByRole('complementary', { name: 'Card preview' });
        // Beside the preview, the table leaves out Priority Source so Status stays whole. The
        // column drops once the table's width is measured, a frame after the preview opens.
        await waitFor(() => {
            expect(
                screen.queryByRole('columnheader', { name: 'Priority Source' })
            ).not.toBeInTheDocument();
        });
        const frame = within(preview).getByTitle('Card preview of 冒険');

        expect(frame).toHaveAttribute('sandbox', '');
        expect(frame.getAttribute('srcdoc')).toContain('冒険の終わりに雪が降った。');
        expect(within(preview).getByRole('link', { name: 'Edit card formats' })).toHaveAttribute(
            'href',
            expect.stringMatching(/\/settings\/anki$/u)
        );

        await user.click(screen.getByRole('button', { name: 'Card format' }));
        await user.click(await screen.findByRole('menuitemradio', { name: 'Reading note' }));

        expect(within(preview).getByText('Reading note')).toBeVisible();
        // Reading note puts the Reading field first.
        expect(frame.getAttribute('srcdoc')).toMatch(/>Reading<[\s\S]*>Expression</u);
    });

    it('keeps Priority Source beside the preview in a 1280 px window', async () => {
        const configured = { width: window.innerWidth, height: window.innerHeight };

        await page.viewport(1280, 800);
        try {
            renderRoute('/queue');

            expect(
                await screen.findByRole('columnheader', { name: 'Priority Source' })
            ).toBeVisible();
            expect(screen.getByRole('complementary', { name: 'Card preview' })).toBeVisible();
        } finally {
            await page.viewport(configured.width, configured.height);
        }
    });

    it('removes the selected cards and sends the rest', async () => {
        const user = userEvent.setup();
        renderRoute('/queue');

        await user.click(await screen.findByRole('checkbox', { name: 'Select 雪' }));
        await user.click(screen.getByRole('checkbox', { name: 'Select 村' }));
        await user.click(screen.getByRole('button', { name: 'Remove (2)' }));

        expect(screen.getByText('10 Queued cards')).toBeVisible();

        expect(screen.queryByRole('button', { name: '雪' })).not.toBeInTheDocument();

        // The 2 cards already in Anki are skipped and leave too; the one Anki refuses stays. The
        // Send steps on an interval; a fake one runs it to the end at once.
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
        await user.click(screen.getByRole('button', { name: 'Send all (10)' }));
        act(() => {
            vi.advanceTimersByTime(60_000);
        });

        expect(
            await screen.findByRole('heading', { name: '7 created, 2 already in Anki, 1 failed' })
        ).toBeInTheDocument();

        await user.click(screen.getAllByRole('button', { name: 'Close' }).at(-1)!);

        expect(await screen.findByText('1 Queued card')).toBeVisible();
    });

    it('keeps Send off while Anki is closed, with the reason', async () => {
        setAnkiStatus('closed');
        renderRoute('/queue');

        const send = await screen.findByRole('button', { name: 'Send all (12)' });

        expect(send).toHaveAttribute('aria-disabled', 'true');
        expect(send).toHaveAccessibleDescription(
            'Anki is not running. You can still add and remove Queued cards. Start Anki to send them.'
        );
    });

    it('sends to Settings when Anki is off', async () => {
        setAnkiStatus('off');
        renderRoute('/queue');

        expect(await screen.findByRole('heading', { name: 'Anki is off' })).toBeVisible();
        expect(screen.getByRole('link', { name: 'Open Anki settings' })).toHaveAttribute(
            'href',
            '/settings/anki'
        );
    });

    it('asks to set up a card format that has no deck yet', async () => {
        const user = userEvent.setup();
        renderRoute('/queue');

        await user.click(await screen.findByRole('button', { name: 'Card format' }));
        await user.click(await screen.findByRole('menuitemradio', { name: 'Reading note' }));

        expect(
            await screen.findByText('The Reading note has no deck and no note type yet.')
        ).toBeVisible();
    });

    it('stops a Send and keeps the cards it did not reach', async () => {
        const user = userEvent.setup();
        renderRoute('/queue');

        await user.click(await screen.findByRole('button', { name: 'Send all (12)' }));
        await user.click(await screen.findByRole('button', { name: 'Stop' }));

        expect(await screen.findByRole('heading', { name: /created/ })).toBeInTheDocument();

        await user.click(screen.getAllByRole('button', { name: 'Close' }).at(-1)!);

        // Some cards are left, so focus goes back to Send.
        await expect.poll(() => document.activeElement?.textContent).toMatch(/Send all/);
    });
});
