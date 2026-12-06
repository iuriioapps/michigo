import { ORPCError } from '@orpc/client';
import { useQuery } from '@tanstack/react-query';
import {
    Link,
    Outlet,
    createRootRouteWithContext,
    useLocation,
    useParams
} from '@tanstack/react-router';
import { useRef, useState, type ComponentProps } from 'react';

import { NewProjectProvider, useNewProject } from '@/components/new-project-dialog';
import { AppSidebar, type AppSection, type SidebarLink } from '@/components/patterns/app-sidebar';
import { RouteError } from '@/components/route-fallbacks';
import { Toaster } from '@/components/ui/toast';
import { textLang } from '@/lib/lang';
import { useMainError } from '@/lib/main-errors';
import { orpc } from '@/lib/rpc';
import { useShortcut } from '@/lib/use-shortcut';
import { useSidebarCollapsed } from '@/lib/use-sidebar-collapsed';
import type { RouterContext } from '@/router';

export const Route = createRootRouteWithContext<RouterContext>()({ component: AppShell });

const sectionPaths = {
    projects: '/',
    wordBank: '/words',
    wordLists: '/lists',
    cardQueue: '/queue',
    settings: '/settings'
} as const satisfies Record<AppSection, string>;

const isSection = (key: string): key is AppSection => key in sectionPaths;
const sections = Object.keys(sectionPaths).filter(isSection);

// Exact, so the router's own `aria-current` agrees with the sidebar's current section.
function renderLink(link: SidebarLink, props: ComponentProps<'a'>) {
    return 'section' in link ? (
        <Link to={sectionPaths[link.section]} activeOptions={{ exact: true }} {...props} />
    ) : (
        <Link to="/projects/$projectId" params={{ projectId: link.projectId }} {...props} />
    );
}

function Sidebar() {
    // The same query the projects grid reads, so creating a project updates both.
    const projects = useQuery(orpc.projects.list.queryOptions());
    const openNewProject = useNewProject();
    const [rail, toggleRail] = useSidebarCollapsed();
    const pathname = useLocation({ select: location => location.pathname });
    const { projectId } = useParams({ strict: false });
    const searchRef = useRef<HTMLInputElement>(null);
    const [searchOpen, setSearchOpen] = useState(false);

    // ⌘K focuses the search field (ADR 0008); the rail opens its popover, which focuses the field.
    useShortcut({
        'Mod+k': () => {
            if (rail) {
                setSearchOpen(true);
            } else {
                searchRef.current?.focus();
            }
        }
    });

    return (
        <AppSidebar
            rail={rail}
            current={sections.find(section => sectionPaths[section] === pathname)}
            currentProjectId={projectId}
            projects={(projects.data ?? []).map(project => ({
                id: project.id,
                name: project.name,
                // The first code point, so a name that starts outside the BMP keeps its whole character.
                initial: (Array.from(project.name)[0] ?? '').toUpperCase(),
                lang: textLang(project.name)
            }))}
            // shortcut: fixed statuses and a search that goes nowhere, until the Anki, Reference data and Search features land.
            anki="off"
            referenceData={{ status: 'upToDate' }}
            renderLink={renderLink}
            onToggleRail={toggleRail}
            onNewProject={openNewProject}
            onSearch={() => undefined}
            searchRef={searchRef}
            searchOpen={searchOpen}
            onSearchOpenChange={setSearchOpen}
        />
    );
}

/**
 * The shell every route renders inside: the sidebar beside a scrolling content pane, and the
 * toast corner. Each page's header carries the window drag band of the content pane.
 */
function AppShell() {
    // An error the main process did not catch arrives as a code only.
    const [mainError, dismissMainError] = useMainError();

    return (
        <Toaster>
            <NewProjectProvider>
                <div className="flex h-screen overflow-hidden">
                    <Sidebar />
                    <main className="min-w-0 flex-1 overflow-y-auto">
                        {mainError === undefined ? (
                            <Outlet />
                        ) : (
                            <RouteError error={new ORPCError(mainError)} reset={dismissMainError} />
                        )}
                    </main>
                </div>
            </NewProjectProvider>
        </Toaster>
    );
}
