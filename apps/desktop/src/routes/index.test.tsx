import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { projects } from '../fake/projects';
import { renderRoute } from '../test/render';

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
    renderRoute('/');

    // Scoped to the content pane: the sidebar's "+" carries the same name,
    // because it opens the same dialog.
    const main = await screen.findByRole('main');
    await user.click(await within(main).findByRole('button', { name: /New Project/ }));

    return screen.getByLabelText('Name');
}

describe('projects route', () => {
    it('lists each Project with its Coverage and links it to its page', async () => {
        renderRoute('/');

        const grid = await screen.findByRole('list', { name: 'Projects' });

        expect(within(grid).getAllByRole('listitem')).toHaveLength(projects.length);
        expect(within(grid).getByRole('link', { name: /星降る森の旅人/ })).toHaveAttribute(
            'href',
            '/projects/hoshi'
        );
        expect(within(grid).getByRole('meter', { name: 'Coverage of 風の図書館' })).toBeVisible();
        expect(within(grid).getByText('Target of 95% reached')).toBeVisible();
        expect(screen.getByText('3 Projects, 31 Sources')).toBeVisible();
    });

    it('marks a Japanese name as Japanese and leaves a Latin one alone', async () => {
        renderRoute('/');

        const grid = await screen.findByRole('list', { name: 'Projects' });

        expect(within(grid).getByRole('heading', { name: '星降る森の旅人' })).toHaveAttribute(
            'lang',
            'ja'
        );
        expect(within(grid).getByRole('heading', { name: 'J-pop lyrics' })).not.toHaveAttribute(
            'lang'
        );
    });

    it('closes the New Project dialog on Create', async () => {
        const user = userEvent.setup();
        const input = await openDialog(user);

        expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();

        await user.type(input, '   ');

        expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();

        await user.type(input, 'Lantern Street');
        await user.click(screen.getByRole('button', { name: 'Create' }));

        // The dialog leaves the DOM after its exit transition.
        await waitFor(() => {
            expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
        });
    });

    it('opens the dialog empty again after Cancel', async () => {
        const user = userEvent.setup();
        const input = await openDialog(user);

        await user.type(input, 'Lantern Street');
        await user.click(screen.getByRole('button', { name: 'Cancel' }));
        await waitFor(() => {
            expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
        });

        await user.click(
            within(screen.getByRole('main')).getByRole('button', { name: /New Project/ })
        );

        expect(screen.getByLabelText('Name')).toHaveValue('');
    });

    describe('on a first open', () => {
        const kept = [...projects];

        beforeEach(() => {
            projects.splice(0);
        });
        afterEach(() => {
            projects.push(...kept);
        });

        it('shows Get started and the empty state, and Dismiss hides only Get started', async () => {
            const user = userEvent.setup();
            renderRoute('/');

            const getStarted = await screen.findByRole('region', { name: 'Get started' });

            expect(within(getStarted).getAllByRole('heading', { level: 3 })).toHaveLength(3);
            expect(screen.getByText('No Projects yet', { selector: 'p' })).toBeVisible();
            expect(
                screen.getByRole('heading', { name: 'No Projects yet', level: 2 })
            ).toBeVisible();

            await user.click(screen.getByRole('button', { name: 'Dismiss Get started' }));

            expect(screen.queryByRole('region', { name: 'Get started' })).not.toBeInTheDocument();
            expect(
                within(screen.getByRole('main')).getAllByRole('button', { name: /New Project/ })
            ).toHaveLength(2);
        });
    });
});
