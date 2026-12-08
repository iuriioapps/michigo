import { screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../test/render';

describe('project route', () => {
    it('opens when a Project card is clicked', async () => {
        const user = userEvent.setup();
        renderRoute('/');

        const grid = await screen.findByRole('list', { name: 'Projects' });
        await user.click(within(grid).getByRole('link', { name: /キノの旅/ }));

        expect(await screen.findByRole('heading', { name: 'キノの旅', level: 1 })).toHaveAttribute(
            'lang',
            'ja'
        );
    });

    it('opens from the sidebar and marks that entry active', async () => {
        const user = userEvent.setup();
        renderRoute('/');

        const sidebar = await screen.findByRole('complementary');
        await user.click(within(sidebar).getByRole('link', { name: /J-pop lyrics/ }));

        expect(
            await screen.findByRole('heading', { name: 'J-pop lyrics', level: 1 })
        ).toBeInTheDocument();
        expect(within(sidebar).getByRole('link', { name: /J-pop lyrics/ })).toHaveAttribute(
            'data-status',
            'active'
        );
    });

    it('returns to the grid through the breadcrumb', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/frieren');

        // Scoped to the content pane: the sidebar has a Projects link too.
        const main = await screen.findByRole('main');
        await user.click(await within(main).findByRole('link', { name: 'Projects' }));

        expect(
            await screen.findByRole('heading', { name: 'Projects', level: 1 })
        ).toBeInTheDocument();
    });

    it('says so when the id matches nothing', async () => {
        renderRoute('/projects/does-not-exist');

        expect(
            await screen.findByRole('heading', { name: 'Project not found', level: 1 })
        ).toBeInTheDocument();
    });
});
