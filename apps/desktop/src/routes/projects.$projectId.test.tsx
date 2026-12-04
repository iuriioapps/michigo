import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { ORPCError } from '@orpc/client';

import { createApiStub, renderRoute } from '../test/render';

describe('project detail route', () => {
    it('opens when a project card is clicked', async () => {
        const user = userEvent.setup();
        renderRoute('/', createApiStub({}, ['Frieren']));

        // Scoped to the content pane: the sidebar carries a link of the same name.
        const grid = await screen.findByRole('main');
        await user.click(await within(grid).findByRole('link', { name: /Frieren/ }));

        expect(
            await screen.findByRole('heading', { name: 'Frieren', level: 1 })
        ).toBeInTheDocument();
        expect(screen.getByText('Details')).toBeInTheDocument();
    });

    it('opens when the sidebar entry is clicked', async () => {
        const user = userEvent.setup();
        renderRoute('/', createApiStub({}, ['Solo Leveling']));

        const sidebar = await screen.findByRole('complementary');
        await user.click(await within(sidebar).findByRole('link', { name: /Solo Leveling/ }));

        expect(
            await screen.findByRole('heading', { name: 'Solo Leveling', level: 1 })
        ).toBeInTheDocument();
    });

    it('marks the open project as active in the sidebar', async () => {
        renderRoute('/projects/project-0', createApiStub({}, ['Frieren']));

        const sidebar = await screen.findByRole('complementary');

        expect(await within(sidebar).findByRole('link', { name: /Frieren/ })).toHaveAttribute(
            'data-status',
            'active'
        );
    });

    it('returns to the grid from the detail page', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/project-0', createApiStub({}, ['Frieren']));

        await user.click(await screen.findByRole('link', { name: /All projects/ }));

        expect(
            await screen.findByRole('heading', { name: 'Projects', level: 1 })
        ).toBeInTheDocument();
    });

    it('shows when the project was created, with the instant in a time element', async () => {
        renderRoute('/projects/project-0', createApiStub({}, ['Frieren']));

        const created = await screen.findByText('Sep 25, 2026, 12:00 AM');

        expect(created.tagName).toBe('TIME');
        expect(created).toHaveAttribute('datetime', '2026-09-25T00:00:00Z');
    });

    it('marks a Japanese name as Japanese in the grid, the sidebar and the page', async () => {
        const user = userEvent.setup();
        renderRoute('/', createApiStub({}, ['葬送のフリーレン', 'Frieren']));

        const grid = await screen.findByRole('main');
        const sidebar = screen.getByRole('complementary');

        expect(
            await within(grid).findByRole('heading', { name: '葬送のフリーレン' })
        ).toHaveAttribute('lang', 'ja');
        expect(within(grid).getByRole('heading', { name: 'Frieren' })).not.toHaveAttribute('lang');
        expect(within(sidebar).getByRole('link', { name: /葬送のフリーレン/ })).toHaveAttribute(
            'lang',
            'ja'
        );

        await user.click(within(grid).getByRole('link', { name: /葬送のフリーレン/ }));

        expect(
            await screen.findByRole('heading', { name: '葬送のフリーレン', level: 1 })
        ).toHaveAttribute('lang', 'ja');
    });

    it('says so when the id matches nothing', async () => {
        renderRoute('/projects/does-not-exist', createApiStub({}, ['Frieren']));

        expect(
            await screen.findByRole('heading', { name: 'Project not found', level: 1 })
        ).toBeInTheDocument();
    });

    it('shows the error screen when the Project cannot load, and Try again loads it', async () => {
        const user = userEvent.setup();
        const api = createApiStub({}, ['Frieren']);
        let failures = 1;
        const list = api.projects.list;

        renderRoute(
            '/projects/project-0',
            createApiStub({
                projects: {
                    ...api.projects,
                    list: (input, options) =>
                        failures-- > 0
                            ? Promise.reject(new ORPCError('storage.busy'))
                            : list(input, options)
                }
            })
        );

        expect(await screen.findByText('Error code: storage.busy')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Try again' }));

        expect(
            await screen.findByRole('heading', { name: 'Frieren', level: 1 })
        ).toBeInTheDocument();
    });

    it('shows a code, never the message, when the page itself fails', async () => {
        const api = createApiStub({}, ['Frieren']);

        renderRoute(
            '/projects/project-0',
            createApiStub({
                projects: {
                    ...api.projects,
                    list: () => Promise.reject(new TypeError("Cannot read 'MyShow.srt'"))
                }
            })
        );

        expect(await screen.findByText('Error code: renderer.uncaught')).toBeInTheDocument();
        expect(screen.queryByText(/MyShow/)).not.toBeInTheDocument();
    });
});
