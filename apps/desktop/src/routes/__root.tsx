import type { TokenizerState } from '@michigo/core/schemas';
import { ORPCError } from '@orpc/client';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
    Link,
    Outlet,
    createRootRouteWithContext,
    useLocation,
    useNavigate,
    useParams,
    useRouter
} from '@tanstack/react-router';
import {
    useEffect,
    useEffectEvent,
    useId,
    useRef,
    useState,
    type ComponentProps,
    type ReactNode,
    type Ref
} from 'react';
import { useTranslation } from 'react-i18next';

import { NewProjectProvider, useNewProject } from '@/components/features/new-project-dialog';
import { AppSidebar, type AppSection, type SidebarLink } from '@/components/patterns/app-sidebar';
import { RouteError, RoutePending } from '@/components/features/route-fallbacks';
import {
    TokenizerFailure,
    megabytes,
    useTokenizer
} from '@/components/features/tokenizer-download';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Toaster, useToastManager } from '@/components/ui/toast';
import { appStatus } from '@/fake/projects';
import { backgroundDictionary, recount, useSystem, type BackgroundEvent } from '@/fake/system';
import { latestRelease, useUpdateStatus } from '@/fake/update';
import { textLang } from '@/lib/lang';
import { useMainError } from '@/lib/main-errors';
import { orpc } from '@/lib/rpc';
import { retryStartup, useStartup } from '@/lib/startup';
import { useShortcut } from '@/lib/use-shortcut';
import { useSidebarCollapsed } from '@/lib/use-sidebar-collapsed';
import type { RouterContext } from '@/router';

export const Route = createRootRouteWithContext<RouterContext>()({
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
    const projects = useQuery(orpc.projects.list.queryOptions());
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
        },
        'Mod+\\': toggleRail
    });

    return (
        <AppSidebar
            rail={rail}
            current={sections.find(section => inSection(section, pathname))}
            currentProjectId={projectId}
            // Newest first. A failed list shows its code on the Projects page.
            projects={(projects.data ?? []).toReversed().map(project => ({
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

type TokenizerProgressState = Exclude<TokenizerState, { state: 'checking' | 'ready' }>;
type StartupKind = 'inUse' | 'newer' | 'migrating' | 'newBuild';

/** A start-up state that keeps the app closed, in the whole window. */
function StartupScreen({
    kind,
    headingRef,
    children
}: {
    kind: StartupKind;
    headingRef?: Ref<HTMLHeadingElement>;
    children: ReactNode;
}) {
    const { t } = useTranslation();
    const titleId = useId();

    return (
        <div
            className="grid h-screen place-items-center px-8"
            // Each screen replaces the whole window, so a screen reader has to hear of it.
            role={kind === 'migrating' || kind === 'newBuild' ? 'status' : 'alert'}
        >
            {/* The window drag band, which a page header carries elsewhere. */}
            <div className="titlebar-drag fixed inset-x-0 top-0 h-(--titlebar-inset)" />
            <section className="flex w-full max-w-120 flex-col gap-4" aria-labelledby={titleId}>
                <h1 id={titleId} ref={headingRef} tabIndex={-1} className="outline-none">
                    {t(`system.${kind}.title`)}
                </h1>
                <p className="text-muted">{t(`system.${kind}.body`)}</p>
                {children}
            </section>
        </div>
    );
}

function Migrating({ percent }: { percent: number }) {
    const { t } = useTranslation();

    return (
        <StartupScreen kind="migrating">
            <Progress
                size={8}
                aria-label={t('system.migrating.title')}
                getAriaValueText={() => t('system.migrating.progress', { percent })}
                value={percent}
            />
        </StartupScreen>
    );
}

function NewBuild({ tokenizer }: { tokenizer: TokenizerProgressState }) {
    const { t } = useTranslation();
    const headingRef = useRef<HTMLHeadingElement>(null);
    const installing = tokenizer.state === 'installing';
    const percent = Math.floor((tokenizer.doneBytes / tokenizer.totalBytes) * 100);
    const text = installing
        ? t('system.newBuild.installing', { percent })
        : t('system.newBuild.progress', {
              done: megabytes(tokenizer.doneBytes),
              total: megabytes(tokenizer.totalBytes)
          });

    return (
        <StartupScreen kind="newBuild" headingRef={headingRef}>
            <Progress
                size={8}
                aria-label={t('system.newBuild.title')}
                getAriaValueText={() => text}
                value={tokenizer.doneBytes}
                max={tokenizer.totalBytes}
            />
            {tokenizer.state === 'failed' ? (
                <TokenizerFailure failure={tokenizer} headingRef={headingRef} />
            ) : (
                // The progress bar has the same value. This region is live, and would speak every step.
                <p aria-hidden className="text-sm text-muted tabular-nums">
                    {text}
                </p>
            )}
        </StartupScreen>
    );
}

/** The database did not open: what the learner can do about it depends on the code. */
function StartupFailed({ code, retrying }: { code: string; retrying: boolean }) {
    const { t } = useTranslation();
    const router = useRouter();
    const retry = useMutation({ mutationFn: retryStartup, meta: { refresh: false } });
    const pending = retrying || retry.isPending;
    const quit = useMutation(orpc.app.quit.mutationOptions({ meta: { refresh: false } }));

    // The page behind this screen may have failed with the same code, so it loads again.
    useEffect(
        () => () => {
            void router.invalidate();
        },
        [router]
    );

    switch (code) {
        case 'storage.inUse': {
            return (
                <StartupScreen kind="inUse">
                    <Button
                        variant="primary"
                        className="self-start"
                        // aria-disabled keeps the focus here when the database is still in use.
                        aria-disabled={pending || undefined}
                        aria-busy={pending || undefined}
                        onClick={() => {
                            if (!pending) {
                                retry.mutate();
                            }
                        }}
                    >
                        {t('system.inUse.retry')}
                    </Button>
                </StartupScreen>
            );
        }
        case 'storage.newer': {
            return (
                <StartupScreen kind="newer">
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
                </StartupScreen>
            );
        }
        default: {
            return (
                <div role="alert">
                    <RouteError
                        error={new ORPCError(code)}
                        reset={() => {
                            retry.mutate();
                        }}
                        pending={pending}
                        body={t('routes.startupErrorBody')}
                    />
                </div>
            );
        }
    }
}

/** Nothing for the first moment, so a normal start does not flash; then that Michigo is loading. */
function Opening() {
    const [slow, setSlow] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => {
            setSlow(true);
        }, 100);

        return () => {
            clearTimeout(timer);
        };
    }, []);

    return slow ? (
        <main>
            <RoutePending />
        </main>
    ) : null;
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
    const { t } = useTranslation();
    // An error the main process did not catch arrives as a code only.
    const [mainError, dismissMainError] = useMainError();
    const pathname = useLocation({ select: location => location.pathname });
    const startup = useStartup();
    const tokenizer = useTokenizer();
    const navigate = useNavigate();
    const missing =
        tokenizer.data === undefined ||
        tokenizer.data.state === 'checking' ||
        tokenizer.data.state === 'ready'
            ? undefined
            : tokenizer.data;
    // Michigo cannot read text without the Tokenizer dictionary, so a new install opens on the
    // first start, and every other page waits for it. An update downloads in a screen of its own.
    const toSetup = missing?.update === false && pathname !== '/setup';

    useEffect(() => {
        if (toSetup) {
            void navigate({ to: '/setup', replace: true });
        }
    }, [toSetup, navigate]);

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
                {startup.state === 'failed' ? (
                    <main>
                        <StartupFailed code={startup.code} retrying={startup.retrying === true} />
                    </main>
                ) : startup.state === 'migrating' ? (
                    <main>
                        <Migrating percent={startup.percent} />
                    </main>
                ) : tokenizer.isError && tokenizer.data?.state !== 'ready' ? (
                    // An open page needs the stream no more, so it stays.
                    <main>
                        <div role="alert">
                            <RouteError
                                error={tokenizer.error}
                                reset={() => {
                                    void tokenizer.refetch();
                                }}
                                pending={tokenizer.isFetching}
                                body={t('routes.tokenizerErrorBody')}
                            />
                        </div>
                    </main>
                ) : startup.state === 'opening' ||
                  tokenizer.data === undefined ||
                  tokenizer.data.state === 'checking' ||
                  toSetup ? (
                    <Opening />
                ) : missing?.update === true ? (
                    <main>
                        <NewBuild tokenizer={missing} />
                    </main>
                ) : pathname === '/setup' ? (
                    <main>{outlet}</main>
                ) : (
                    <div className="flex h-screen overflow-hidden">
                        <Sidebar />
                        <main className="min-w-0 flex-1 overflow-y-auto">{outlet}</main>
                    </div>
                )}
            </NewProjectProvider>
        </Toaster>
    );
}
