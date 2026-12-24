import { createColumnHelper } from '@tanstack/react-table';
import { BookOpen, Check, ChevronRight, Ellipsis, Upload } from 'lucide-react';
import {
    createContext,
    use,
    useCallback,
    useMemo,
    useRef,
    useState,
    type ComponentProps,
    type ComponentType,
    type ReactElement,
    type ReactNode
} from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { CoverageBar } from '@/components/ui/coverage-bar';
import {
    DataTable,
    dataTableCellClasses,
    type dataTableFeatures
} from '@/components/ui/data-table';
import * as Menu from '@/components/ui/menu';
import { Meta } from '@/components/ui/meta';
import { numericClasses } from '@/components/ui/table';
import * as Tooltip from '@/components/ui/tooltip';
import { textLang } from '@/lib/lang';
import { useWidth } from '@/lib/use-width';
import { cn } from '@/lib/utils';

import { RowDrag, useSourcesTableDrag } from './sources-table-drag';

/** The counts of a Source or a group, which arrive together in a second call. */
export type SourcesTableCounts = {
    /** The Coverage target in percent: the Source's own, or the Project's for a group. */
    target: number;
} & (
    | { words?: undefined; unknown?: undefined; coverage?: undefined; gapWords?: undefined }
    | {
          words: number;
          unknown: number;
          /** Percent of Known Occurrences. */
          coverage: number;
          /** Gap words left to reach the target; read only below the target. */
          gapWords: number;
      }
);

export type SourcesTableSource = SourcesTableCounts & {
    id: string;
    title: string;
    /** The format as shown, such as "Subtitles (SRT)". */
    format: string;
};

export type SourcesTableGroup = SourcesTableCounts & {
    id: string;
    name: string;
    collapsed: boolean;
    sources: readonly SourcesTableSource[];
};

export type SourcesTableItemKind = 'group' | 'source';

export interface SourcesTableProps {
    groups: readonly SourcesTableGroup[];
    ungrouped: readonly SourcesTableSource[];
    /** The list has not arrived yet. */
    loading?: boolean;
    /** Shown in place of the table for a Project with no Source and no group. */
    empty?: ReactNode;
    /** Renders the link that opens a Source in the Reader, such as a router `<Link>`, spreading every prop. */
    renderSourceLink: (id: string, props: ComponentProps<'a'>) => ReactElement;
    onCollapseChange: (groupId: string, collapsed: boolean) => void;
    /** A Source moved by drag or menu, to `index` among the Sources of the group (null: Ungrouped). */
    onMoveSource: (sourceId: string, groupId: string | null, index: number) => void;
    /** A group moved by drag or menu, to `index` among the groups. */
    onMoveGroup: (groupId: string, index: number) => void;
    onImportHere: (groupId: string) => void;
    /** Files from the OS dropped on a group row, and how many folders came with them. */
    onDropFiles: (groupId: string, files: File[], folders: number) => void;
    onRename: (kind: SourcesTableItemKind, id: string) => void;
    onDelete: (kind: SourcesTableItemKind, id: string) => void;
    /** Leaves out the row menus and the drag, so the rows only open. */
    readOnly?: boolean;
    /** Layout only; the scroll box needs a height. */
    className?: string;
}

/** Where a row sits: what a drag carries and what a drop target reports. */
export type SourcesTablePlace =
    | { kind: 'source'; id: string; group: string | null; index: number; size: number }
    | { kind: 'group'; id: string; index: number; size: number }
    | { kind: 'ungrouped'; index: number; size: number };

/** A move to report; `index` is where the row ends up. */
export type SourcesTableMove =
    | { kind: 'source'; id: string; group: string | null; index: number }
    | { kind: 'group'; id: string; index: number };

type Row =
    | { kind: 'source'; source: SourcesTableSource; place: SourcesTablePlace & { kind: 'source' } }
    | { kind: 'group'; group: SourcesTableGroup; place: SourcesTablePlace & { kind: 'group' } }
    | { kind: 'ungrouped'; place: SourcesTablePlace & { kind: 'ungrouped' } };

const helper = createColumnHelper<typeof dataTableFeatures, Row>();

type SourceRow = Row & { kind: 'source' };

/** What the cells read, so the columns stay one fixed list and React keeps each cell mounted. */
interface CellContextValue {
    table: string;
    readOnly: boolean;
    groups: readonly SourcesTableGroup[];
    ungrouped: readonly SourcesTableSource[];
    renderSourceLink: SourcesTableProps['renderSourceLink'];
    move: (next: SourcesTableMove) => void;
    onRename: SourcesTableProps['onRename'];
    onDelete: SourcesTableProps['onDelete'];
}

const CellContext = createContext<CellContextValue | undefined>(undefined);

function useCellContext(): CellContextValue {
    const context = use(CellContext);

    if (context === undefined) {
        throw new Error('A Sources table cell renders outside the Sources table');
    }

    return context;
}

// The table renders each `cell` as a component, so a cell made inside the render would be a new
// component type each time and remount, losing the row menu that focus returns to.
function sourceCell(Render: ComponentType<SourceRow>) {
    return function SourceCell({ row }: { row: { original: Row } }) {
        return row.original.kind === 'source' ? <Render {...row.original} /> : null;
    };
}

const linkClasses =
    'inline-flex min-w-0 items-center gap-1.5 font-medium text-accent underline ' +
    'decoration-transparent underline-offset-3 transition-colors duration-fast ease-default ' +
    'hover:decoration-current focus-visible:decoration-current [&>svg]:size-3.5 [&>svg]:opacity-0 ' +
    'hover:[&>svg]:opacity-100 focus-visible:[&>svg]:opacity-100';

/**
 * The Sources of a Project in their groups, then the Ungrouped ones, on the Data table. Rows
 * move by drag or by the row menus, a polite live region reads each move, and files from the
 * OS drop on a group row. Controlled: the feature keeps the order and runs the import.
 */
export function SourcesTable({
    groups,
    ungrouped,
    loading = false,
    empty,
    renderSourceLink,
    onCollapseChange,
    onMoveSource,
    onMoveGroup,
    onImportHere,
    onDropFiles,
    onRename,
    onDelete,
    readOnly = false,
    className
}: SourcesTableProps) {
    const { t } = useTranslation();
    const [announcement, setAnnouncement] = useState('');

    const rows = useMemo(() => {
        const list: Row[] = [];
        const sources = (items: readonly SourcesTableSource[], group: string | null) => {
            items.forEach((source, index) =>
                list.push({
                    kind: 'source',
                    source,
                    place: { kind: 'source', id: source.id, group, index, size: items.length }
                })
            );
        };
        groups.forEach((group, index) => {
            list.push({
                kind: 'group',
                group,
                place: { kind: 'group', id: group.id, index, size: group.sources.length }
            });
            if (!group.collapsed) {
                sources(group.sources, group.id);
            }
        });
        if (groups.length > 0) {
            list.push({
                kind: 'ungrouped',
                place: { kind: 'ungrouped', index: groups.length, size: ungrouped.length }
            });
        }
        sources(ungrouped, null);

        return list;
    }, [groups, ungrouped]);

    // Reports a move and reads it out (WCAG 4.1.3), as the row may leave the screen.
    const move = useCallback(
        (next: SourcesTableMove) => {
            const position = next.index + 1;
            if (next.kind === 'group') {
                onMoveGroup(next.id, next.index);
                const name = groups.find(group => group.id === next.id)?.name ?? '';
                setAnnouncement(t('patterns.sourcesTable.movedGroup', { name, position }));

                return;
            }
            onMoveSource(next.id, next.group, next.index);
            const name =
                [...groups.flatMap(group => group.sources), ...ungrouped].find(
                    source => source.id === next.id
                )?.title ?? '';
            const group =
                next.group === null
                    ? t('patterns.sourcesTable.ungrouped')
                    : (groups.find(item => item.id === next.group)?.name ?? '');
            setAnnouncement(t('patterns.sourcesTable.movedSource', { name, position, group }));
        },
        [t, groups, ungrouped, onMoveGroup, onMoveSource]
    );

    const scroll = useRef<HTMLDivElement>(null);
    const table = useSourcesTableDrag(scroll, move, onDropFiles);
    const width = useWidth(scroll);
    // A narrow box drops Kind, which the Source's own header shows, before the table scrolls.
    const narrow = width !== undefined && width < fullWidth;

    const cellContext = useMemo(
        () => ({ table, readOnly, groups, ungrouped, renderSourceLink, move, onRename, onDelete }),
        [table, readOnly, groups, ungrouped, renderSourceLink, move, onRename, onDelete]
    );
    const columns = useMemo(() => makeColumns(t), [t]);
    const visibility = useMemo(() => ({ kind: !narrow, menu: !readOnly }), [narrow, readOnly]);

    function renderGroup(row: Row, colSpan: number) {
        if (row.kind === 'ungrouped') {
            return (
                <td colSpan={colSpan} className={dataTableCellClasses}>
                    <RowDrag table={table} place={row.place} />
                    {t('patterns.sourcesTable.ungrouped')}
                </td>
            );
        }
        if (row.kind === 'source') {
            return undefined;
        }
        const { group, place } = row;

        return (
            <>
                <td colSpan={narrow ? 1 : 2} className={dataTableCellClasses}>
                    <div className="flex min-w-0 items-center gap-1">
                        <Button
                            variant="ghost"
                            icon={28}
                            aria-expanded={!group.collapsed}
                            aria-label={t(
                                group.collapsed
                                    ? 'patterns.sourcesTable.expand'
                                    : 'patterns.sourcesTable.collapse',
                                { name: group.name }
                            )}
                            onClick={() => onCollapseChange(group.id, !group.collapsed)}
                        >
                            <ChevronRight
                                aria-hidden
                                className={cn(
                                    'transition-transform duration-fast ease-default',
                                    group.collapsed ? '' : 'rotate-90'
                                )}
                            />
                        </Button>
                        <RowDrag key={group.id} table={table} place={place} name={group.name} />
                        <span lang={textLang(group.name)} className="truncate">
                            {group.name}
                        </span>
                        <Meta>
                            {t('patterns.sourcesTable.sources', { count: group.sources.length })}
                        </Meta>
                        <span className="ml-auto hidden in-data-files:inline">
                            <Chip tone="selected">{t('patterns.sourcesTable.importHere')}</Chip>
                        </span>
                    </div>
                </td>
                <td className={dataTableCellClasses}>
                    <CoverageCell counts={group} name={group.name} />
                </td>
                <td className={cn(dataTableCellClasses, numericClasses)}>
                    <NumberCell value={group.words} />
                </td>
                <td className={cn(dataTableCellClasses, numericClasses)}>
                    <NumberCell value={group.unknown} />
                </td>
                <td className={cn(dataTableCellClasses, numericClasses)}>
                    <GapCell counts={group} />
                </td>
                <td className={dataTableCellClasses}>
                    <RowMenu name={group.name}>
                        <Menu.Item onClick={() => onImportHere(group.id)}>
                            <Upload aria-hidden />
                            {t('patterns.sourcesTable.importHere')}
                        </Menu.Item>
                        <Menu.Separator />
                        <Menu.Item onClick={() => onRename('group', group.id)}>
                            {t('patterns.sourcesTable.rename')}
                        </Menu.Item>
                        <Menu.Item
                            disabled={place.index === 0}
                            onClick={() => move({ ...place, index: place.index - 1 })}
                        >
                            {t('patterns.sourcesTable.moveUp')}
                        </Menu.Item>
                        <Menu.Item
                            disabled={place.index === groups.length - 1}
                            onClick={() => move({ ...place, index: place.index + 1 })}
                        >
                            {t('patterns.sourcesTable.moveDown')}
                        </Menu.Item>
                        <Menu.Separator />
                        <Menu.Item variant="danger" onClick={() => onDelete('group', group.id)}>
                            {t('patterns.sourcesTable.deleteGroup')}
                        </Menu.Item>
                    </RowMenu>
                </td>
            </>
        );
    }

    return (
        <CellContext value={cellContext}>
            <DataTable
                label={t('patterns.sourcesTable.label')}
                className={className}
                // The fixed columns take about 700 px, or 550 without Kind; the Title keeps the rest.
                minWidth={narrow ? narrowWidth : fullWidth}
                columnVisibility={visibility}
                columns={columns}
                rowCount={loading ? undefined : rows.length}
                getRow={index => rows[index]}
                getRowId={row =>
                    row.kind === 'ungrouped' ? 'ungrouped' : `${row.kind}:${row.place.id}`
                }
                getRowName={row =>
                    row.kind === 'source'
                        ? row.source.title
                        : row.kind === 'group'
                          ? row.group.name
                          : ''
                }
                renderGroup={renderGroup}
                empty={empty}
                summary={announcement}
                scrollRef={scroll}
            />
        </CellContext>
    );
}

function MenuHeader() {
    const { t } = useTranslation();

    return <span className="sr-only">{t('patterns.sourcesTable.menu')}</span>;
}

function RowMenu({ name, children }: { name: string; children: ReactNode }) {
    const { t } = useTranslation();
    const label = t('patterns.sourcesTable.menuFor', { name });

    return (
        <Menu.Root>
            <Menu.Trigger render={<Button variant="ghost" icon={28} />} aria-label={label}>
                <Ellipsis aria-hidden />
            </Menu.Trigger>
            <Menu.Popup align="end" aria-label={label}>
                {children}
            </Menu.Popup>
        </Menu.Root>
    );
}

function CoverageCell({ counts, name }: { counts: SourcesTableCounts; name: string }) {
    const { t } = useTranslation();
    if (counts.coverage === undefined) {
        return (
            <span className="block h-2.5 w-30 max-w-full rounded-sm bg-muted">
                <span className="sr-only">{t('patterns.sourcesTable.counting')}</span>
            </span>
        );
    }

    return (
        <div className="flex items-center gap-2">
            <CoverageBar
                className="grow"
                value={counts.coverage}
                target={counts.target}
                aria-label={t('patterns.sourcesTable.coverageOf', { name })}
            />
            <span className="w-11 text-right text-sm tabular-nums">
                {t('patterns.sourcesTable.percent', { value: counts.coverage })}
            </span>
        </div>
    );
}

function GapCell({ counts }: { counts: SourcesTableCounts }) {
    const { t } = useTranslation();
    if (counts.coverage === undefined) {
        return null;
    }
    if (counts.coverage >= counts.target) {
        return (
            <Meta>
                <Check aria-hidden />
                {t('patterns.sourcesTable.reached')}
            </Meta>
        );
    }

    return t('patterns.sourcesTable.number', { value: counts.gapWords });
}

function TitleCell({ source, place }: SourceRow) {
    const { t } = useTranslation();
    const { table, readOnly, renderSourceLink } = useCellContext();

    return (
        <div className="flex min-w-0 items-center gap-1">
            {readOnly ? null : <RowDrag table={table} place={place} name={source.title} />}
            <Tooltip.Root>
                <Tooltip.Trigger
                    render={renderSourceLink(source.id, {
                        lang: textLang(source.title),
                        className: linkClasses,
                        children: (
                            <>
                                <span className="truncate">{source.title}</span>
                                <BookOpen aria-hidden />
                            </>
                        )
                    })}
                />
                <Tooltip.Popup>
                    {t('patterns.sourcesTable.open', { name: source.title })}
                </Tooltip.Popup>
            </Tooltip.Root>
        </div>
    );
}

function KindCell({ source }: SourceRow) {
    return <span className="text-sm">{source.format}</span>;
}

function SourceCoverageCell({ source }: SourceRow) {
    return <CoverageCell counts={source} name={source.title} />;
}

/** Empty until the counts arrive; the Coverage cell says that Michigo is counting. */
function NumberCell({ value }: { value: number | undefined }) {
    const { t } = useTranslation();

    return value === undefined ? null : t('patterns.sourcesTable.number', { value });
}

function WordsCell({ source }: SourceRow) {
    return <NumberCell value={source.words} />;
}

function UnknownCell({ source }: SourceRow) {
    return <NumberCell value={source.unknown} />;
}

function SourceGapCell({ source }: SourceRow) {
    return <GapCell counts={source} />;
}

function SourceMenuCell({ source, place }: SourceRow) {
    const { t } = useTranslation();
    const { groups, ungrouped, move, onRename, onDelete } = useCellContext();

    return (
        <RowMenu name={source.title}>
            <Menu.Item onClick={() => onRename('source', source.id)}>
                {t('patterns.sourcesTable.rename')}
            </Menu.Item>
            <Menu.Item
                disabled={place.index === 0}
                onClick={() => move({ ...place, index: place.index - 1 })}
            >
                {t('patterns.sourcesTable.moveUp')}
            </Menu.Item>
            <Menu.Item
                disabled={place.index === place.size - 1}
                onClick={() => move({ ...place, index: place.index + 1 })}
            >
                {t('patterns.sourcesTable.moveDown')}
            </Menu.Item>
            {groups.length === 0 ? null : (
                <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger>{t('patterns.sourcesTable.moveTo')}</Menu.SubmenuTrigger>
                    <Menu.Popup
                        side="right"
                        sideOffset={0}
                        aria-label={t('patterns.sourcesTable.moveTo')}
                    >
                        {[...groups, undefined].map(group => (
                            <Menu.Item
                                key={group?.id ?? ''}
                                disabled={(group?.id ?? null) === place.group}
                                onClick={() =>
                                    move({
                                        kind: 'source',
                                        id: source.id,
                                        group: group?.id ?? null,
                                        index: group?.sources.length ?? ungrouped.length
                                    })
                                }
                            >
                                {group ? (
                                    <span lang={textLang(group.name)}>{group.name}</span>
                                ) : (
                                    t('patterns.sourcesTable.ungrouped')
                                )}
                            </Menu.Item>
                        ))}
                    </Menu.Popup>
                </Menu.SubmenuRoot>
            )}
            <Menu.Separator />
            <Menu.Item variant="danger" onClick={() => onDelete('source', source.id)}>
                {t('patterns.sourcesTable.delete')}
            </Menu.Item>
        </RowMenu>
    );
}

const cells = {
    title: sourceCell(TitleCell),
    kind: sourceCell(KindCell),
    coverage: sourceCell(SourceCoverageCell),
    words: sourceCell(WordsCell),
    unknown: sourceCell(UnknownCell),
    gap: sourceCell(SourceGapCell),
    menu: sourceCell(SourceMenuCell)
};

// px, as the measure gives them.
const fullWidth = 900;
const narrowWidth = 750;

function makeColumns(t: TFunction) {
    return helper.columns([
        helper.display({
            id: 'title',
            header: t('patterns.sourcesTable.title'),
            cell: cells.title
        }),
        helper.display({
            id: 'kind',
            header: t('patterns.sourcesTable.kind'),
            size: 150,
            cell: cells.kind
        }),
        helper.display({
            id: 'coverage',
            header: t('patterns.sourcesTable.coverage'),
            size: 200,
            cell: cells.coverage
        }),
        helper.display({
            id: 'words',
            header: t('patterns.sourcesTable.words'),
            size: 80,
            meta: { numeric: true },
            cell: cells.words
        }),
        helper.display({
            id: 'unknown',
            header: t('patterns.sourcesTable.unknown'),
            size: 80,
            meta: { numeric: true },
            cell: cells.unknown
        }),
        helper.display({
            id: 'gap',
            header: t('patterns.sourcesTable.gapWords'),
            size: 112,
            meta: { numeric: true },
            cell: cells.gap
        }),
        helper.display({
            id: 'menu',
            header: MenuHeader,
            // The 28 px button and the cell's 12 px sides; the canvas's 48 clips it.
            size: 52,
            cell: cells.menu
        })
    ]);
}
