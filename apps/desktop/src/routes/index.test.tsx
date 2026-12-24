import type { Project } from '@michigo/core/schemas';
import { ORPCError } from '@orpc/client';
import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { projects } from '../fake/projects';
import { type ApiStub, createApiStub, renderRoute } from '../test/render';

async function openDialog(user: ReturnType<typeof userEvent.setup>, api?: ApiStub) {
    renderRoute('/', api);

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
        expect(screen.getByText('3 Projects, 12 Sources')).toBeVisible();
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

    it('lists a new Project on the page and first in the sidebar, and opens it empty', async () => {
        const user = userEvent.setup();
        const input = await openDialog(user);

        await user.type(input, '  Lantern Street  ');
        await user.click(screen.getByRole('button', { name: 'Create' }));

        const grid = await screen.findByRole('list', { name: 'Projects' });
        const card = await within(grid).findByRole('link', { name: /Lantern Street/ });
        const recent = screen.getByRole('navigation', { name: 'Recent projects' });
        expect(card).toHaveTextContent('0 Sources');
        expect(within(card).queryByRole('meter')).not.toBeInTheDocument();
        expect(within(recent).getAllByRole('link')[0]).toHaveTextContent('Lantern Street');

        await waitFor(() => {
            expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
        });
        await user.click(card);

        expect(
            await screen.findByRole('heading', { name: 'Lantern Street', level: 1 })
        ).toBeVisible();
        expect(await screen.findByText('No Sources yet')).toBeVisible();

        // Nothing is read yet, so no tab may claim that every word or pattern is Known.
        for (const tab of ['Words', 'Grammar']) {
            await user.click(screen.getByRole('link', { name: tab }));
            await expect
                .poll(() => screen.getByRole('link', { name: tab }).getAttribute('aria-current'))
                .toBe('page');
            expect(await screen.findByText('No Sources yet')).toBeVisible();
        }
    });

    it('keeps the dialog and the name when Create fails, and shows the code', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const create = vi
            .fn<typeof stub.projects.create>()
            .mockRejectedValue(new ORPCError('storage.failed'));
        const input = await openDialog(
            user,
            createApiStub({ projects: { ...stub.projects, create } })
        );

        await user.type(input, 'Lantern Street');
        await user.click(screen.getByRole('button', { name: 'Create' }));

        expect(await screen.findByRole('alert')).toHaveTextContent('storage.failed');
        expect(input).toHaveValue('Lantern Street');
        expect(screen.getByRole('button', { name: 'Create' })).toHaveFocus();
    });

    it('sends one Create while the first is pending', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const create = vi
            .fn<typeof stub.projects.create>()
            .mockReturnValue(new Promise(() => undefined));
        const input = await openDialog(
            user,
            createApiStub({ projects: { ...stub.projects, create } })
        );

        await user.type(input, 'Lantern Street');
        await user.keyboard('{Enter}');
        const submit = screen.getByRole('button', { name: 'Create' });
        await expect.poll(() => submit.getAttribute('aria-busy')).toBe('true');
        await user.keyboard('{Enter}{Escape}');

        expect(create).toHaveBeenCalledOnce();
        // Closed, it could not tell that the write failed.
        expect(input).toBeVisible();
        expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    });

    it('moves the focus to the page button when the first Project replaces the empty state', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const made: Project[] = [];
        renderRoute(
            '/',
            createApiStub({
                projects: {
                    ...stub.projects,
                    list: () => Promise.resolve([...made]),
                    create: async (input, options) => {
                        const project = await stub.projects.create(input, options);
                        made.push(project);

                        return project;
                    }
                }
            })
        );
        const heading = await screen.findByRole('heading', { name: 'No Projects yet', level: 2 });
        const buttons = within(screen.getByRole('main')).getAllByRole('button', {
            name: 'New Project'
        });

        await user.click(buttons[1]!);
        await user.type(screen.getByLabelText('Name'), 'Lantern Street');
        await user.click(screen.getByRole('button', { name: 'Create' }));

        await expect.poll(() => document.activeElement).toBe(buttons[0]);
        expect(heading).not.toBeInTheDocument();
    });

    it('keeps the Projects on the page when a later read fails, and Try again clears the error', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const loaded = await stub.projects.list(undefined, {});
        const list = vi.fn<typeof stub.projects.list>().mockResolvedValue(loaded);
        const { queryClient } = renderRoute(
            '/',
            createApiStub({ projects: { ...stub.projects, list } })
        );
        const grid = await screen.findByRole('list', { name: 'Projects' });

        list.mockRejectedValueOnce(new ORPCError('storage.failed'));
        await queryClient.invalidateQueries();

        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent('storage.failed');
        expect(within(grid).getAllByRole('listitem')).toHaveLength(projects.length);

        await user.click(within(alert).getByRole('button', { name: 'Try again' }));
        await expect.poll(() => screen.queryByRole('alert')).toBeNull();
    });

    it('shows the code when the Projects cannot be read', async () => {
        const stub = createApiStub();
        const list = vi
            .fn<typeof stub.projects.list>()
            .mockRejectedValue(new ORPCError('storage.failed'));
        renderRoute('/', createApiStub({ projects: { ...stub.projects, list } }));

        expect(await screen.findByText(/storage\.failed/)).toBeVisible();
    });

    it('on a first open shows Get started and the empty state, and Dismiss hides only Get started', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const list = vi.fn<typeof stub.projects.list>().mockResolvedValue([]);
        const api = createApiStub({ projects: { ...stub.projects, list } });
        const { unmount } = renderRoute('/', api);

        const getStarted = await screen.findByRole('region', { name: 'Get started' });

        expect(within(getStarted).getAllByRole('heading', { level: 3 })).toHaveLength(3);
        expect(screen.getByText('No Projects yet', { selector: 'p' })).toBeVisible();
        expect(screen.getByRole('heading', { name: 'No Projects yet', level: 2 })).toBeVisible();

        await user.click(screen.getByRole('button', { name: 'Dismiss Get started' }));

        expect(screen.queryByRole('region', { name: 'Get started' })).not.toBeInTheDocument();
        expect(
            within(screen.getByRole('main')).getAllByRole('button', { name: /New Project/ })
        ).toHaveLength(2);
        expect(
            within(screen.getByRole('main')).getAllByRole('button', { name: /New Project/ })[0]
        ).toHaveFocus();

        // For good, so also the next time that Michigo starts.
        await expect
            .poll(async () => (await api.settings.get(undefined, {})).showGetStarted)
            .toBe(false);
        unmount();
        renderRoute('/', api);
        await screen.findByRole('heading', { name: 'No Projects yet', level: 2 });
        expect(screen.queryByRole('region', { name: 'Get started' })).toBeNull();
    });

    it('hides Get started at once, and until the page knows that it was not dismissed', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const settings = await stub.settings.get(undefined, {});
        const saved = Promise.withResolvers<undefined>();
        const read = Promise.withResolvers<typeof settings>();
        renderRoute('/', {
            ...stub,
            projects: { ...stub.projects, list: () => Promise.resolve([]) },
            settings: { get: () => read.promise, set: () => saved.promise }
        });
        await screen.findByRole('heading', { name: 'No Projects yet', level: 2 });
        expect(screen.queryByRole('region', { name: 'Get started' })).toBeNull();

        read.resolve(settings);
        await user.click(await screen.findByRole('button', { name: 'Dismiss Get started' }));

        expect(screen.queryByRole('region', { name: 'Get started' })).toBeNull();
        saved.resolve(undefined);
    });

    it('names a failure of the settings only where they decide something', async () => {
        const stub = createApiStub();
        const settings = {
            ...stub.settings,
            get: () => Promise.reject(new ORPCError('storage.failed'))
        };
        const { unmount } = renderRoute('/', { ...stub, settings });
        await screen.findByRole('list', { name: 'Projects' });
        expect(within(screen.getByRole('main')).queryByRole('alert')).toBeNull();
        unmount();

        renderRoute('/', {
            ...stub,
            settings,
            projects: { ...stub.projects, list: () => Promise.resolve([]) }
        });
        expect(await within(await screen.findByRole('main')).findByRole('alert')).toBeVisible();
    });

    it('shows Get started again when Dismiss could not be saved', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        renderRoute('/', {
            ...stub,
            projects: { ...stub.projects, list: () => Promise.resolve([]) },
            settings: {
                ...stub.settings,
                set: () => Promise.reject(new ORPCError('storage.failed'))
            }
        });

        await user.click(await screen.findByRole('button', { name: 'Dismiss Get started' }));

        expect(await screen.findByText(/storage\.failed/)).toBeInTheDocument();
        expect(await screen.findByRole('region', { name: 'Get started' })).toBeVisible();
    });
});
