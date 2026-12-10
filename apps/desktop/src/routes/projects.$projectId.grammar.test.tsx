import { screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../test/render';

describe('Project Grammar tab', () => {
    it('moves a pattern to Known patterns once it is marked Known', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/grammar');

        const unknown = await screen.findByRole('region', { name: /Unknown patterns/ });
        await user.click(
            within(unknown).getByRole('button', { name: 'Mark Known', description: '〜てしまう' })
        );

        const known = screen.getByRole('region', { name: /Known patterns/ });
        expect(await within(known).findByText('〜てしまう')).toBeInTheDocument();
        expect(within(unknown).queryByText('〜てしまう')).not.toBeInTheDocument();
    });

    it('says where Show all leads until Search shows the sentences', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/grammar');

        await user.click(await screen.findByRole('button', { name: 'Show all 41 sentences' }));

        expect(
            await screen.findByText('All sentences open in Search in a later version.')
        ).toBeInTheDocument();
    });

    it('counts a pattern again for a narrower Scope', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/grammar');

        await screen.findByRole('button', { name: 'Show all 41 sentences' });
        await user.click(screen.getByRole('button', { name: /Scope/ }));
        // The first item is the whole Project; the next is its first group.
        await user.click((await screen.findAllByRole('menuitemradio'))[1]!);

        await expect
            .poll(() => screen.queryByRole('button', { name: 'Show all 41 sentences' }))
            .toBeNull();
        expect(
            screen.getAllByRole('button', { name: /^Show all \d+ sentences$/ }).length
        ).toBeGreaterThan(0);
    });
});
