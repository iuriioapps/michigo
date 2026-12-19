import { screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../test/render';

describe('Card Queue', () => {
    it('previews the card a word opens, in the chosen format', async () => {
        const user = userEvent.setup();
        renderRoute('/queue');

        await user.click(await screen.findByRole('button', { name: '冒険' }));

        const preview = screen.getByRole('complementary', { name: 'Card preview' });
        const frame = within(preview).getByTitle('Card preview of 冒険');

        expect(frame).toHaveAttribute('sandbox', '');
        expect(frame.getAttribute('srcdoc')).toContain('冒険の終わりに雪が降った。');

        await user.click(screen.getByRole('button', { name: 'Card format' }));
        await user.click(await screen.findByRole('menuitemradio', { name: 'Reading note' }));

        expect(within(preview).getByText('Reading note')).toBeVisible();
        expect(frame.getAttribute('srcdoc')?.indexOf('Reading')).toBeLessThan(
            frame.getAttribute('srcdoc')?.indexOf('Expression') ?? 0
        );
    });

    it('removes the selected cards and sends the rest', async () => {
        const user = userEvent.setup();
        renderRoute('/queue');

        await user.click(await screen.findByRole('checkbox', { name: 'Select 雪' }));
        await user.click(screen.getByRole('checkbox', { name: 'Select 村' }));
        await user.click(screen.getByRole('button', { name: 'Remove (2)' }));

        expect(screen.getByText('10 Queued cards')).toBeVisible();

        expect(screen.queryByRole('button', { name: '雪' })).not.toBeInTheDocument();

        // The 2 cards already in Anki are skipped, and leave the Card Queue too.
        await user.click(screen.getByRole('button', { name: 'Send all (10)' }));

        expect(await screen.findByText('Sent 8 cards as Expression notes')).toBeInTheDocument();

        expect(await screen.findByRole('heading', { name: 'No Queued cards' })).toBeVisible();
    });
});
