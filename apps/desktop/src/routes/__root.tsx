import { ORPCError } from '@orpc/client';
import { useMutation } from '@tanstack/react-query';
import {
    Link,
    Outlet,
    createRootRouteWithContext,
    redirect,
    useLocation,
    useNavigate,
    useParams
} from '@tanstack/react-router';
import { useEffect, useEffectEvent, useId, useRef, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

import { NewProjectProvider, useNewProject } from '@/components/features/new-project-dialog';
import { AppSidebar, type AppSection, type SidebarLink } from '@/components/patterns/app-sidebar';
import { RouteError } from '@/components/features/route-fallbacks';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Toaster, useToastManager } from '@/components/ui/toast';
import { appStatus, projects } from '@/fake/projects';
import { isTokenizerInstalled } from '@/fake/setup';
import {
    backgroundDictionary,
    migration,
    newBuild,
    recount,
    setSystem,
    useSystem,
    type BackgroundEvent,
    type StartupState
} from '@/fake/system';
import { latestRelease, useUpdateStatus } from '@/fake/update';
import { textLang } from '@/lib/lang';
import { useMainError } from '@/lib/main-errors';
import { orpc } from '@/lib/rpc';
import { useShortcut } from '@/lib/use-shortcut';
import { useSidebarCollapsed } from '@/lib/use-sidebar-collapsed';
import type { RouterContext } from '@/router';

export const Route = createRootRouteWithContext<RouterContext>()({
    // The start-up check: Michigo cannot read text without the Tokenizer dictionary, so a new
    // install opens on the first start, and every other page waits for it.
    beforeLoad: ({ location }) => {
        if (!isTokenizerInstalled() && location.pathname !== '/setup') {
            throw redirect({ to: '/setup', replace: true });
        }
    },
    component: AppShell
});

const sectionPaths = {
    projects: '/',
    wordBank: '/words',
    wordLists: '/lists',
    cardQueue: '/queue',
    settings: '/settings'
} as const satisfies Record<AppSection, string>;

const isSection = (key: string): key is AppSection => key in sectionPaths;
const sections = Object.keys(sectionPaths).filter(isSection);

// A section is current on its pages too (a Word List under Word Lists); Projects only on `/`.
const inSection = (section: AppSection, pathname: string) =>
    section === 'projects'
        ? pathname === '/'
        : pathname === sectionPaths[section] || pathname.startsWith(`${sectionPaths[section]}/`);

// Exact only for Projects, so the router's own `aria-current` agrees with the sidebar.
function renderLink(link: SidebarLink, props: ComponentProps<'a'>) {
    return 'section' in link ? (
        <Link
            to={sectionPaths[link.section]}
            activeOptions={{ exact: link.section === 'projects' }}
            {...props}
        />
    ) : (
        <Link to="/projects/$projectId" params={{ projectId: link.projectId }} {...props} />
    );
}

function Sidebar() {
    const openNewProject = useNewProject();
    const [rail, toggleRail] = useSidebarCollapsed();
    const pathname = useLocation({ select: location => location.pathname });
    const searchFrom = useLocation({ select: location => location.state.searchFrom });
    const { projectId, sourceId } = useParams({ strict: false });
    const navigate = useNavigate();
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
            current={sections.find(section => inSection(section, pathname))}
            currentProjectId={projectId}
            projects={projects.map(project => ({
                id: project.id,
                name: project.name,
                // The first code point, so a name that starts outside the BMP keeps its whole character.
                initial: (Array.from(project.name)[0] ?? '').toUpperCase(),
                lang: textLang(project.name)
            }))}
            // shortcut: fixture statuses and a search that goes nowhere, until the Anki, Reference data and Search features land.
            anki={appStatus.anki}
            referenceData={appStatus.referenceData}
            cardQueueCount={appStatus.cardQueueCount}
            renderLink={renderLink}
            onToggleRail={toggleRail}
            onNewProject={openNewProject}
            onSearch={query => {
                void navigate({
                    to: '/search',
                    search: { q: query },
                    // A new search from Search keeps the page the first one started from.
                    state: {
                        searchFrom: pathname === '/search' ? searchFrom : { projectId, sourceId }
                    }
                });
            }}
            searchRef={searchRef}
            searchOpen={searchOpen}
            onSearchOpenChange={setSearchOpen}
        />
    );
}

/** Tells about a new release once, when the check on start finds one. */
function UpdateNotice() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const status = useUpdateStatus();

    // Shown once: it stays until the learner closes it, and StrictMode's second run skips it.
    const shown = useRef(false);
    // An effect event: the manager changes with every toast, which would run the effect again.
    const notify = useEffectEvent(() => {
        shown.current = true;
        toasts.add({
            title: t('update.available', { version: latestRelease.version }),
            timeout: 0,
            actionProps: {
                children: t('update.download'),
                onClick: () => {
                    // Main opens the release page in the browser.
                    window.open(latestRelease.url);
                }
            }
        });
    });

    useEffect(() => {
        if (status === 'available' && !shown.current) {
            notify();
        }
    }, [status]);

    return null;
}

/** What the start-up check found before the app can open, in the whole window. */
function StartupScreen({ state }: { state: Exclude<StartupState, 'ready'> }) {
    const { t } = useTranslation();
    const titleId = useId();
    const quit = useMutation(orpc.app.quit.mutationOptions({ meta: { refresh: false } }));
    const progress =
        state === 'migrating' ? (
            <Progress
                size={8}
                aria-label={t('system.migrating.title')}
                getAriaValueText={() =>
                    t('system.migrating.progress', { percent: migration.percent })
                }
                value={migration.percent}
            />
        ) : state === 'newBuild' ? (
            <Progress
                size={8}
                aria-label={t('system.newBuild.title')}
                getAriaValueText={() =>
                    t('system.newBuild.progress', {
                        done: newBuild.doneMb,
                        total: newBuild.totalMb
                    })
                }
                value={newBuild.doneMb}
                max={newBuild.totalMb}
            />
        ) : null;

    return (
        <div className="grid h-screen place-items-center px-8">
            {/* The window drag band, which a page header carries elsewhere. */}
            <div className="titlebar-drag fixed inset-x-0 top-0 h-(--titlebar-inset)" />
            <section className="flex w-full max-w-120 flex-col gap-4" aria-labelledby={titleId}>
                <h1 id={titleId}>{t(`system.${state}.title`)}</h1>
                <p className="text-muted">{t(`system.${state}.body`)}</p>
                {progress}
                {state === 'inUse' ? (
                    <Button
                        variant="primary"
                        className="self-start"
                        // shortcut: Retry opens the app, until main checks the database again.
                        onClick={() => {
                            setSystem({ startup: 'ready' });
                        }}
                    >
                        {t('system.inUse.retry')}
                    </Button>
                ) : null}
                {state === 'newer' ? (
                    <Button
                        variant="primary"
                        className="self-start"
                        disabled={quit.isPending}
                        onClick={() => {
                            quit.mutate(undefined);
                        }}
                    >
                        {t('system.newer.quit')}
                    </Button>
                ) : null}
            </section>
        </div>
    );
}

/** Tells, once each, about work that finished in the background. */
function BackgroundNotices() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const navigate = useNavigate();
    const { event } = useSystem();
    const shown = useRef(0);
    const notify = useEffectEvent((kind: BackgroundEvent) => {
        switch (kind) {
            case 'sourceReload': {
                toasts.add({ title: t('system.background.sourceReload'), type: 'loading' });
                break;
            }
            case 'recount': {
                toasts.add({
                    title: t('system.background.recount', recount),
                    type: 'loading',
                    data: {
                        progress: (recount.done / recount.total) * 100,
                        progressLabel: t('system.background.recountLabel')
                    }
                });
                break;
            }
            case 'grammar': {
                toasts.add({ title: t('system.background.grammar') });
                break;
            }
            case 'referenceInstalled': {
                toasts.add({
                    title: t('system.background.referenceInstalled', {
                        name: backgroundDictionary
                    }),
                    type: 'success'
                });
                break;
            }
            default: {
                toasts.add({
                    title: t('system.background.referenceUpdate', { name: backgroundDictionary }),
                    actionProps: {
                        children: t('system.background.settings'),
                        onClick: () => {
                            void navigate({ to: '/settings/reference' });
                        }
                    }
                });
            }
        }
    });

    useEffect(() => {
        // StrictMode's second run sees the event already shown.
        if (event !== undefined && event.seq > shown.current) {
            shown.current = event.seq;
            notify(event.kind);
        }
    }, [event]);

    return null;
}

/**
 * The shell every route renders inside: the sidebar beside a scrolling content pane, and the
 * toast corner. Each page's header carries the window drag band of the content pane.
 */
function AppShell() {
    // An error the main process did not catch arrives as a code only.
    const [mainError, dismissMainError] = useMainError();
    const pathname = useLocation({ select: location => location.pathname });
    const { startup } = useSystem();
    const outlet =
        mainError === undefined ? (
            <Outlet />
        ) : (
            <RouteError error={new ORPCError(mainError)} reset={dismissMainError} />
        );

    return (
        <Toaster>
            <UpdateNotice />
            <BackgroundNotices />
            <NewProjectProvider>
                {/* The first start and a start-up problem come before the app: no sidebar. */}
                {startup === 'ready' ? (
                    pathname === '/setup' ? (
                        <main>{outlet}</main>
                    ) : (
                        <div className="flex h-screen overflow-hidden">
                            <Sidebar />
                            <main className="min-w-0 flex-1 overflow-y-auto">{outlet}</main>
                        </div>
                    )
                ) : (
                    <main>
                        <StartupScreen state={startup} />
                    </main>
                )}
            </NewProjectProvider>
        </Toaster>
    );
}
