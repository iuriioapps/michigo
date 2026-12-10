import { expect, screen, waitFor } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { AppSidebar, type AppSidebarProps } from './app-sidebar';

// The preview draws every story in light and dark, so each nav landmark appears twice.
const parameters = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } };

const projects: AppSidebarProps['projects'] = [
    { id: 'hoshi', name: '星降る森の旅人', initial: '星', lang: 'ja' },
    { id: 'kaze', name: '風の図書館', initial: '風', lang: 'ja' },
    { id: 'jpop', name: 'J-pop lyrics', initial: 'J' }
];

const meta = preview.meta({
    component: AppSidebar,
    parameters,
    decorators: [Story => <div className="flex h-150">{Story()}</div>],
    args: {
        current: 'projects',
        projects,
        cardQueueCount: 12,
        anki: 'connected',
        referenceData: { status: 'downloading', count: 1 },
        // Plain anchors stand in for the router links the shell renders.
        renderLink: (_link, { children, ...props }) => (
            <a href="#link" {...props}>
                {children}
            </a>
        ),
        onToggleRail: () => undefined,
        onNewProject: () => undefined,
        onSearch: () => undefined,
        searchOpen: false,
        onSearchOpenChange: () => undefined
    }
});

export const Full = meta.story();

export const Rail = meta.story({ args: { rail: true, currentProjectId: 'hoshi' } });

// Popups portal out of the side-by-side panels, so each open story has a light and a dark twin.
export const RailSearch = meta.story({
    parameters: { themes: 'light' },
    args: { rail: true, searchOpen: true },
    // The popover focuses its field once open; axe runs after that.
    play: async () => {
        await waitFor(() =>
            expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveFocus()
        );
    }
});

export const RailSearchDark = meta.story({ ...RailSearch.input, parameters: { themes: 'dark' } });

export const NoRecentProjects = meta.story({
    args: {
        current: 'wordBank',
        projects: [],
        cardQueueCount: 0,
        anki: 'off',
        referenceData: { status: 'upToDate' }
    }
});

const reason = 'Turn on Anki in Settings to use the Card Queue.';

export const CardQueueDisabled = meta.story({
    parameters: { themes: 'light' },
    args: {
        current: 'settings',
        cardQueueDisabled: true,
        anki: 'off',
        referenceData: { status: 'failed', count: 1 }
    },
    play: async ({ canvas, userEvent }) => {
        await userEvent.hover(canvas.getByRole('link', { name: /Card Queue/ }));
        // The reason is in the page once for screen readers, and once more in the tooltip.
        await waitFor(async () => expect(screen.getAllByText(reason)).toHaveLength(2), {
            timeout: 2000
        });
    }
});

export const CardQueueDisabledDark = meta.story({
    ...CardQueueDisabled.input,
    parameters: { themes: 'dark' }
});

export const NotConnected = meta.story({
    args: { anki: 'notConnected', referenceData: { status: 'updateAvailable', count: 2 } }
});
