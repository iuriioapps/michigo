import {
    BookOpen,
    Database,
    Folder,
    Layers,
    List,
    PanelLeft,
    Plug,
    Plus,
    Search,
    Settings,
    TriangleAlert
} from 'lucide-react';
import {
    Fragment,
    useId,
    type ComponentProps,
    type FormEvent,
    type ReactElement,
    type ReactNode,
    type Ref
} from 'react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import * as Popover from '@/components/ui/popover';
import { SearchField } from '@/components/ui/search-field';
import * as Tooltip from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export type AppSection = 'projects' | 'wordBank' | 'wordLists' | 'cardQueue' | 'settings';

/** Where a sidebar link goes; the app turns it into a router link. */
export type SidebarLink = { section: AppSection } | { projectId: string };

export interface SidebarProject {
    id: string;
    name: string;
    /** The rail shows it in place of the name. */
    initial: string;
    /** `ja` for a Japanese name. */
    lang?: string | undefined;
}

export type AnkiStatus = 'connected' | 'notConnected' | 'off';

export type ReferenceDataStatus =
    | { status: 'upToDate' }
    | { status: 'downloading' | 'updateAvailable' | 'failed'; count: number };

export interface AppSidebarProps extends Omit<ComponentProps<'aside'>, 'children'> {
    rail?: boolean;
    current?: AppSection | undefined;
    currentProjectId?: string | undefined;
    projects: readonly SidebarProject[];
    cardQueueCount?: number;
    /** Anki is off: the entry stays focusable and says why in a tooltip. */
    cardQueueDisabled?: boolean;
    anki: AnkiStatus;
    referenceData: ReferenceDataStatus;
    /** Renders a link, such as a router `<Link>`, spreading every prop it gets. */
    renderLink: (link: SidebarLink, props: ComponentProps<'a'>) => ReactElement;
    onToggleRail: () => void;
    onNewProject: () => void;
    onSearch: (query: string) => void;
    /** The search input, so the app's ⌘K can focus it. */
    searchRef?: Ref<HTMLInputElement>;
    /** The rail's search popover, so the app's ⌘K can open it. */
    searchOpen: boolean;
    onSearchOpenChange: (open: boolean) => void;
}

const sections = [
    { section: 'projects', icon: <Folder aria-hidden /> },
    { section: 'wordBank', icon: <BookOpen aria-hidden /> },
    { section: 'wordLists', icon: <List aria-hidden /> },
    { section: 'cardQueue', icon: <Layers aria-hidden /> },
    { section: 'settings', icon: <Settings aria-hidden /> }
] as const;

// The current item is raised on the base color, kept apart from the muted fill of the Section nav.
const raised =
    'aria-[current=page]:bg-base aria-[current=page]:font-medium aria-[current=page]:text-accent ' +
    'aria-[current=page]:shadow-sm aria-[current=page]:ring-1 aria-[current=page]:ring-base';

const item =
    `flex h-8 items-center gap-3 overflow-hidden rounded-md whitespace-nowrap text-body ${raised} ` +
    'transition-colors duration-fast ease-default hover:bg-muted hover:text-heading ' +
    'aria-disabled:opacity-55 [&_svg]:text-muted aria-[current=page]:[&_svg]:text-accent';

const initial =
    'grid size-6 place-items-center rounded-full border border-strong bg-base text-xs/none ' +
    'font-medium text-muted aria-[current=page]:border-brand aria-[current=page]:bg-mark ' +
    'aria-[current=page]:text-accent';

const tones = {
    plain: '',
    ok: '[&_svg]:text-success-solid',
    busy: '[&_svg]:text-primary',
    warn: 'text-warning'
} as const;

function Status({
    tone,
    icon,
    children
}: {
    tone: keyof typeof tones;
    icon: ReactNode;
    children: ReactNode;
}) {
    return (
        <div className={cn('flex items-center gap-2 px-2', tones[tone])}>
            {icon}
            {children}
        </div>
    );
}

/** The app's main navigation, 240 px with labels or a 72 px rail of icons. */
export function AppSidebar({
    rail = false,
    current,
    currentProjectId,
    projects,
    cardQueueCount = 0,
    cardQueueDisabled = false,
    anki,
    referenceData,
    renderLink,
    onToggleRail,
    onNewProject,
    onSearch,
    searchRef,
    searchOpen,
    onSearchOpenChange,
    className,
    ...props
}: AppSidebarProps) {
    const { t } = useTranslation();
    const recentId = useId();
    const reasonId = useId();
    const search = t('patterns.appSidebar.search');
    // main.tsx marks macOS on the root; every other platform uses Ctrl.
    const shortcut =
        document.documentElement.dataset.platform === 'darwin'
            ? t('patterns.appSidebar.searchShortcut.mac')
            : t('patterns.appSidebar.searchShortcut.other');

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const query = new FormData(event.currentTarget).get('query');

        if (typeof query === 'string' && query.trim() !== '') {
            onSearch(query.trim());
        }
    }

    const searchForm = (
        <search className={rail ? undefined : 'mx-3'}>
            <form onSubmit={submit}>
                <SearchField
                    ref={searchRef}
                    name="query"
                    type="search"
                    surface="side"
                    placeholder={search}
                    aria-label={search}
                    hint={rail ? undefined : shortcut}
                />
            </form>
        </search>
    );

    function navItem(section: AppSection, icon: ReactNode) {
        const label = t(`patterns.appSidebar.sections.${section}`);
        const disabled = section === 'cardQueue' && cardQueueDisabled;
        const link = renderLink(
            { section },
            {
                'className': cn(
                    item,
                    rail ? 'justify-center' : 'px-2',
                    // Room for the New Project button, which the rail leaves out.
                    section === 'projects' && !rail && 'peer pr-9'
                ),
                'aria-current': current === section ? 'page' : undefined,
                'aria-label': rail ? label : undefined,
                'title': rail && !disabled ? label : undefined,
                'aria-disabled': disabled || undefined,
                'aria-describedby': disabled ? reasonId : undefined,
                'onClick': disabled ? event => event.preventDefault() : undefined,
                'children': (
                    <>
                        {icon}
                        {rail ? null : <span className="flex-1 truncate">{label}</span>}
                        {rail ||
                        disabled ||
                        cardQueueCount === 0 ||
                        section !== 'cardQueue' ? null : (
                            <Badge>
                                {t('patterns.appSidebar.count', { count: cardQueueCount })}
                            </Badge>
                        )}
                    </>
                )
            }
        );

        if (disabled) {
            return (
                <Tooltip.Root key={section}>
                    <Tooltip.Trigger render={link} />
                    <span id={reasonId} className="sr-only">
                        {t('patterns.appSidebar.cardQueueOff')}
                    </span>
                    <Tooltip.Popup side="right">
                        {t('patterns.appSidebar.cardQueueOff')}
                    </Tooltip.Popup>
                </Tooltip.Root>
            );
        }

        if (section === 'projects' && !rail) {
            return (
                <div key={section} className="relative flex flex-col">
                    {link}
                    <Button
                        variant="ghost"
                        icon={24}
                        className="absolute top-1 right-1 peer-aria-[current=page]:text-accent"
                        aria-label={t('patterns.appSidebar.newProject')}
                        title={t('patterns.appSidebar.newProject')}
                        onClick={onNewProject}
                    >
                        <Plus aria-hidden />
                    </Button>
                </div>
            );
        }

        return <Fragment key={section}>{link}</Fragment>;
    }

    const toggleLabel = rail ? t('patterns.appSidebar.expand') : t('patterns.appSidebar.collapse');
    const reference = referenceData.status;

    return (
        <aside
            className={cn(
                // The divider is an inset shadow, not a border. A border leaves 71 px inside the
                // 72 px rail, which centers each icon on a half pixel and blurs its 1 px strokes.
                'flex shrink-0 flex-col bg-side shadow-[inset_-1px_0_0_var(--color-border-base)]',
                rail ? 'w-18' : 'w-60',
                className
            )}
            {...props}
        >
            {/* The window drag band on macOS, over the title bar inset. */}
            <div className="titlebar-drag h-(--titlebar-inset) shrink-0" />
            <div
                className={cn(
                    'mb-3 flex h-8 items-center gap-2',
                    rail ? 'justify-center' : 'pr-3 pl-5'
                )}
            >
                {rail ? null : (
                    <span className="flex-1 font-display text-xl/none font-medium tracking-[-0.01em] text-heading">
                        {t('patterns.appSidebar.appName')}
                    </span>
                )}
                <Button
                    variant="ghost"
                    icon={28}
                    aria-label={toggleLabel}
                    title={toggleLabel}
                    onClick={onToggleRail}
                >
                    <PanelLeft aria-hidden />
                </Button>
            </div>

            {rail ? (
                <Popover.Root open={searchOpen} onOpenChange={onSearchOpenChange}>
                    <Popover.Trigger
                        render={
                            <Button
                                variant="ghost"
                                icon={28}
                                className="mx-auto"
                                aria-label={search}
                                title={search}
                            />
                        }
                    >
                        <Search aria-hidden />
                    </Popover.Trigger>
                    <Popover.Popup size="field" side="right" aria-label={search} className="w-65">
                        {searchForm}
                    </Popover.Popup>
                </Popover.Root>
            ) : (
                searchForm
            )}

            <nav
                aria-label={t('patterns.appSidebar.main')}
                className="mt-4 flex flex-col gap-0.5 px-3"
            >
                {sections.map(({ section, icon }) => navItem(section, icon))}
            </nav>

            <div
                id={recentId}
                className={cn(
                    'mt-6 mb-1 flex h-6 items-center pr-3 pl-5 text-xs font-medium text-muted',
                    (rail || projects.length === 0) && 'sr-only'
                )}
            >
                {t('patterns.appSidebar.recent')}
            </div>
            <nav
                aria-labelledby={recentId}
                className={cn(
                    'flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3',
                    rail && 'items-center gap-2'
                )}
            >
                {projects.map(project => (
                    <Fragment key={project.id}>
                        {renderLink(
                            { projectId: project.id },
                            {
                                'lang': project.lang,
                                'className': rail ? initial : cn(item, 'px-2'),
                                'aria-current':
                                    currentProjectId === project.id ? 'page' : undefined,
                                'aria-label': rail ? project.name : undefined,
                                'title': rail ? project.name : undefined,
                                'children': rail ? (
                                    project.initial
                                ) : (
                                    <span className="truncate">{project.name}</span>
                                )
                            }
                        )}
                    </Fragment>
                ))}
                {rail || projects.length === 0
                    ? null
                    : renderLink(
                          { section: 'projects' },
                          {
                              className:
                                  'flex h-7 items-center px-2 text-sm text-accent hover:underline',
                              children: t('patterns.appSidebar.seeAll')
                          }
                      )}
            </nav>

            {rail ? null : (
                <div className="flex flex-col gap-1 border-t border-base px-3 pt-3 pb-4 text-xs text-muted [&_svg]:size-3.5 [&_svg]:shrink-0">
                    <Status
                        tone={anki === 'connected' ? 'ok' : anki === 'off' ? 'plain' : 'warn'}
                        icon={
                            anki === 'notConnected' ? (
                                <TriangleAlert aria-hidden />
                            ) : (
                                <Plug aria-hidden />
                            )
                        }
                    >
                        {t(`patterns.appSidebar.anki.${anki}`)}
                    </Status>
                    <Status
                        tone={
                            reference === 'upToDate'
                                ? 'ok'
                                : reference === 'failed'
                                  ? 'warn'
                                  : 'busy'
                        }
                        icon={
                            reference === 'failed' ? (
                                <TriangleAlert aria-hidden />
                            ) : (
                                <Database aria-hidden />
                            )
                        }
                    >
                        {referenceData.status === 'upToDate'
                            ? t('patterns.appSidebar.referenceData.upToDate')
                            : t(`patterns.appSidebar.referenceData.${referenceData.status}`, {
                                  count: referenceData.count
                              })}
                    </Status>
                </div>
            )}
        </aside>
    );
}
