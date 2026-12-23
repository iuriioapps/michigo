import { render, screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { renderRoute } from '@/test/render';

import { AppSidebar } from './app-sidebar';

describe('AppSidebar pattern', () => {
    it('reports the rail toggle and leaves the rail to its caller', async () => {
        const onToggleRail = vi.fn<() => void>();
        render(
            <AppSidebar
                projects={[]}
                anki="off"
                referenceData={{ status: 'upToDate' }}
                renderLink={(_link, { children, ...props }) => (
                    <a href="#link" {...props}>
                        {children}
                    </a>
                )}
                onToggleRail={onToggleRail}
                onNewProject={vi.fn<() => void>()}
                onSearch={vi.fn<(query: string) => void>()}
                searchOpen={false}
                onSearchOpenChange={vi.fn<() => void>()}
            />
        );

        await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));

        expect(onToggleRail).toHaveBeenCalledOnce();
        expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();
    });

    it('submits the search text', async () => {
        const onSearch = vi.fn<(query: string) => void>();
        render(
            <AppSidebar
                projects={[]}
                anki="off"
                referenceData={{ status: 'upToDate' }}
                renderLink={(_link, { children, ...props }) => (
                    <a href="#link" {...props}>
                        {children}
                    </a>
                )}
                onToggleRail={vi.fn<() => void>()}
                onNewProject={vi.fn<() => void>()}
                onSearch={onSearch}
                searchOpen={false}
                onSearchOpenChange={vi.fn<() => void>()}
            />
        );

        await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'まほう{Enter}');

        expect(onSearch).toHaveBeenCalledWith('まほう');
    });

    it('says why a disabled Card Queue is off, in its description and tooltip', async () => {
        render(
            <AppSidebar
                projects={[]}
                cardQueueDisabled
                anki="off"
                referenceData={{ status: 'upToDate' }}
                renderLink={(_link, { children, ...props }) => (
                    <a href="#link" {...props}>
                        {children}
                    </a>
                )}
                onToggleRail={vi.fn<() => void>()}
                onNewProject={vi.fn<() => void>()}
                onSearch={vi.fn<(query: string) => void>()}
                searchOpen={false}
                onSearchOpenChange={vi.fn<() => void>()}
            />
        );
        const reason = 'Turn on Anki in Settings to use the Card Queue.';
        const cardQueue = screen.getByRole('link', { name: 'Card Queue' });

        await userEvent.hover(cardQueue);

        expect(cardQueue).toHaveAccessibleDescription(reason);
        // The tooltip is visual only, beside the sr-only reason the link already names.
        await expect.poll(() => screen.queryAllByText(reason)).toHaveLength(2);
    });
});

describe('AppSidebar in the shell', () => {
    it('focuses the search field on Mod+K', async () => {
        renderRoute('/');
        const field = await screen.findByRole('searchbox', { name: 'Search' });

        await userEvent.keyboard('{Control>}k{/Control}');

        expect(field).toHaveFocus();
    });

    it('opens the rail search popover on Mod+K and focuses its field', async () => {
        const user = userEvent.setup();
        renderRoute('/');
        const sidebar = await screen.findByRole('complementary');
        await user.click(within(sidebar).getByRole('button', { name: 'Collapse sidebar' }));

        await userEvent.keyboard('{Control>}k{/Control}');

        const field = await screen.findByRole('searchbox', { name: 'Search' });
        await expect.poll(() => document.activeElement).toBe(field);
    });

    it('collapses and expands on Mod+\\', async () => {
        renderRoute('/');
        const sidebar = await screen.findByRole('complementary');
        await within(sidebar).findByRole('button', { name: 'Collapse sidebar' });

        await userEvent.keyboard('{Control>}\\{/Control}');
        expect(
            await within(sidebar).findByRole('button', { name: 'Expand sidebar' })
        ).toBeVisible();

        await userEvent.keyboard('{Control>}\\{/Control}');
        expect(
            await within(sidebar).findByRole('button', { name: 'Collapse sidebar' })
        ).toBeVisible();
    });

    it('navigates to another route when a nav item is clicked', async () => {
        const user = userEvent.setup();
        renderRoute('/');

        expect(
            await screen.findByRole('heading', { name: 'Projects', level: 1 })
        ).toBeInTheDocument();

        await user.click(screen.getByRole('link', { name: 'Settings' }));

        expect(
            await screen.findByRole('heading', { name: 'Settings', level: 1 })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: 'Projects', level: 1 })
        ).not.toBeInTheDocument();
    });

    it('marks the matched route as the active nav item', async () => {
        renderRoute('/queue');

        expect(await screen.findByRole('link', { name: /Card Queue/ })).toHaveAttribute(
            'aria-current',
            'page'
        );
    });

    it('opens the new project dialog from the + beside the project list', async () => {
        const user = userEvent.setup();
        renderRoute('/');

        const sidebar = await screen.findByRole('complementary');
        await user.click(within(sidebar).getByRole('button', { name: 'New Project' }));

        expect(await screen.findByLabelText('Name')).toBeInTheDocument();
    });

    it('opens that dialog from a route that has no new project button of its own', async () => {
        const user = userEvent.setup();
        // The dialog lives in the shell, not in the projects route, so the "+"
        // has to work from anywhere the sidebar is visible.
        renderRoute('/settings');

        const sidebar = await screen.findByRole('complementary');
        await user.click(within(sidebar).getByRole('button', { name: 'New Project' }));

        expect(await screen.findByLabelText('Name')).toBeInTheDocument();
    });

    it('collapses to an icon rail and expands again', async () => {
        const user = userEvent.setup();
        renderRoute('/');
        const sidebar = await screen.findByRole('complementary');

        await user.click(within(sidebar).getByRole('button', { name: 'Collapse sidebar' }));

        // The search field has no room in the rail, so it becomes an icon button.
        expect(within(sidebar).queryByRole('searchbox')).not.toBeInTheDocument();
        expect(within(sidebar).getByRole('button', { name: 'Search' })).toBeInTheDocument();

        await user.click(within(sidebar).getByRole('button', { name: 'Expand sidebar' }));

        expect(within(sidebar).getByRole('searchbox')).toBeInTheDocument();
    });

    it('keeps every nav item reachable by name while collapsed', async () => {
        const user = userEvent.setup();
        renderRoute('/');
        const sidebar = await screen.findByRole('complementary');

        await user.click(within(sidebar).getByRole('button', { name: 'Collapse sidebar' }));

        // The labels are hidden visually, not removed, so navigation still works
        // and assistive technology still announces each destination.
        for (const name of ['Projects', 'Word Bank', 'Word Lists', 'Card Queue', 'Settings']) {
            expect(within(sidebar).getByRole('link', { name })).toBeInTheDocument();
        }

        await user.click(within(sidebar).getByRole('link', { name: 'Settings' }));

        expect(
            await screen.findByRole('heading', { name: 'Settings', level: 1 })
        ).toBeInTheDocument();
    });

    it('centers each section icon in the rail', async () => {
        const user = userEvent.setup();
        renderRoute('/');
        const sidebar = await screen.findByRole('complementary');

        await user.click(within(sidebar).getByRole('button', { name: 'Collapse sidebar' }));

        for (const name of ['Projects', 'Word Bank', 'Settings']) {
            const link = within(sidebar).getByRole('link', { name });
            const box = link.getBoundingClientRect();
            const icon = link.querySelector('svg')?.getBoundingClientRect();

            expect(
                Math.abs((icon?.left ?? 0) + (icon?.width ?? 0) / 2 - (box.left + box.width / 2))
            ).toBeLessThan(1);
        }
    });

    it('still lists projects when collapsed', async () => {
        const user = userEvent.setup();
        renderRoute('/');
        const sidebar = await screen.findByRole('complementary');

        expect(
            await within(sidebar).findByRole('link', { name: 'J-pop lyrics' })
        ).toBeInTheDocument();

        await user.click(within(sidebar).getByRole('button', { name: 'Collapse sidebar' }));

        expect(within(sidebar).getByRole('link', { name: 'J-pop lyrics' })).toBeInTheDocument();
    });

    it('remembers that it was collapsed', async () => {
        const user = userEvent.setup();
        const first = renderRoute('/');
        await user.click(
            within(await screen.findByRole('complementary')).getByRole('button', {
                name: 'Collapse sidebar'
            })
        );
        first.unmount();

        renderRoute('/');

        expect(
            within(await screen.findByRole('complementary')).getByRole('button', {
                name: 'Expand sidebar'
            })
        ).toBeInTheDocument();
    });
});
