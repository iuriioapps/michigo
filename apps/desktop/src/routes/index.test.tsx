import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../test/render';

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
    renderRoute('/');

    expect(
        await screen.findByText('No projects yet. Create one to get started.')
    ).toBeInTheDocument();

    // Scoped to the content pane: the sidebar's "+" carries the same name,
    // because it opens the same dialog.
    const header = screen.getByRole('main');
    await user.click(within(header).getByRole('button', { name: /New project/ }));

    return screen.getByLabelText('Name');
}

describe('projects route', () => {
    it('creates a project and shows it in both the grid and the sidebar', async () => {
        const user = userEvent.setup();
        const input = await openDialog(user);

        await user.type(input, 'Frieren');
        await user.click(screen.getByRole('button', { name: 'OK' }));

        // Two copies: one project card, one sidebar entry. Both read the same
        // query, so this is what proves the invalidation is wired.
        await waitFor(() => {
            expect(screen.getAllByText('Frieren')).toHaveLength(2);
        });
        // The dialog leaves the DOM after its exit transition.
        await waitFor(() => {
            expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
        });
    });

    it('refuses to submit a blank name', async () => {
        const user = userEvent.setup();
        const input = await openDialog(user);

        expect(screen.getByRole('button', { name: 'OK' })).toBeDisabled();

        await user.type(input, '   ');

        expect(screen.getByRole('button', { name: 'OK' })).toBeDisabled();
    });

    it('adds nothing when cancelled', async () => {
        const user = userEvent.setup();
        const input = await openDialog(user);

        await user.type(input, 'Solo Leveling');
        await user.click(screen.getByRole('button', { name: 'Cancel' }));

        await waitFor(() => {
            expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
        });
        expect(screen.queryByText('Solo Leveling')).not.toBeInTheDocument();
        expect(screen.getByText('No projects yet. Create one to get started.')).toBeInTheDocument();
    });
});
