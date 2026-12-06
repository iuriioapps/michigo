import { Menu as BaseMenu } from '@base-ui/react/menu';
import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import type { DragLocationHistory } from '@atlaskit/pragmatic-drag-and-drop/types';
import {
    draggable,
    dropTargetForElements,
    monitorForElements
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { pointerOutsideOfPreview } from '@atlaskit/pragmatic-drag-and-drop/element/pointer-outside-of-preview';
import { setCustomNativeDragPreview } from '@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview';
import {
    dropTargetForExternal,
    monitorForExternal
} from '@atlaskit/pragmatic-drag-and-drop/external/adapter';
import { containsFiles, getFiles } from '@atlaskit/pragmatic-drag-and-drop/external/file';
import { autoScrollForElements } from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element';
import { attachClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/attach-closest-edge';
import { extractClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/extract-closest-edge';
import type { Edge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/types';
import { getReorderDestinationIndex } from '@atlaskit/pragmatic-drag-and-drop-hitbox/util/get-reorder-destination-index';
import { createColumnHelper } from '@tanstack/react-table';
import { BookOpen, Check, ChevronRight, Ellipsis, Upload } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { CoverageBar } from '@/components/ui/coverage-bar';
import {
    DataTable,
    dataTableCellClasses,
    type dataTableFeatures
} from '@/components/ui/data-table';
import { DragHandle, DragPreview } from '@/components/ui/drag-handle';
import * as Menu from '@/components/ui/menu';
import { Meta } from '@/components/ui/meta';
import { numericClasses } from '@/components/ui/table';
import { textLang } from '@/lib/lang';
import { cn } from '@/lib/utils';

/** The counts of a Source or a group; Coverage and Gap words arrive in a second call. */
export interface SourcesTableCounts {
    words: number;
    unknown: number;
    /** Percent of Known Occurrences; undefined while it is still counted. */
    coverage?: number;
    /** The Coverage target in percent: the Source's own, or the Project's for a group. */
    target: number;
    /** Gap words left to reach the target; read only below the target. */
    gapWords?: number;
}

export interface SourcesTableSource extends SourcesTableCounts {
    id: string;
    title: string;
    /** The format as shown, such as "Subtitles (SRT)". */
    format: string;
}

export interface SourcesTableGroup extends SourcesTableCounts {
    id: string;
    name: string;
    collapsed: boolean;
    sources: readonly SourcesTableSource[];
}

export type SourcesTableItemKind = 'group' | 'source';

export interface SourcesTableProps {
    groups: readonly SourcesTableGroup[];
    ungrouped: readonly SourcesTableSource[];
    /** The list has not arrived yet. */
    loading?: boolean;
    /** Shown in place of the table for a Project with no Source and no group. */
    empty?: ReactNode;
    onOpenSource: (id: string) => void;
    onCollapseChange: (groupId: string, collapsed: boolean) => void;
    /** A Source moved by drag or menu, to `index` among the Sources of the group (null: Ungrouped). */
    onMoveSource: (sourceId: string, groupId: string | null, index: number) => void;
    /** A group moved by drag or menu, to `index` among the groups. */
    onMoveGroup: (groupId: string, index: number) => void;
    onImportHere: (groupId: string) => void;
    /** Files from the OS dropped on a group row. */
    onDropFiles: (groupId: string, files: File[]) => void;
    onRename: (kind: SourcesTableItemKind, id: string) => void;
    onDelete: (kind: SourcesTableItemKind, id: string) => void;
    /** Layout only; the scroll box needs a height. */
    className?: string;
}

/** Where a row sits: what a drag carries and what a drop target reports. */
type Place =
    | { kind: 'source'; id: string; group: string | null; index: number; size: number }
    | { kind: 'group'; id: string; index: number; size: number }
    | { kind: 'ungrouped'; index: number; size: number };

type Row =
    | { kind: 'source'; source: SourcesTableSource; place: Place & { kind: 'source' } }
    | { kind: 'group'; group: SourcesTableGroup; place: Place & { kind: 'group' } }
    | { kind: 'ungrouped'; place: Place & { kind: 'ungrouped' } };

type Move =
    | { kind: 'source'; id: string; group: string | null; index: number }
    | { kind: 'group'; id: string; index: number };

/**
 * The move a drop of `dragged` on `target` makes, or null where it would change nothing. A row
 * edge drops before or after that row; a group row or Ungrouped without an edge takes the Source
 * at its end. A group drops only on the top edge of a group row, or of Ungrouped for the end.
 */
export function moveFor(dragged: Place, target: Place, edge: Edge | null): Move | null {
    if (dragged.kind === 'group') {
        if (target.kind === 'source' || edge === null) {
            return null;
        }
        const index = getReorderDestinationIndex({
            startIndex: dragged.index,
            indexOfTarget: target.index,
            closestEdgeOfTarget: edge,
            axis: 'vertical'
        });

        return index === dragged.index ? null : { kind: 'group', id: dragged.id, index };
    }
    if (dragged.kind === 'ungrouped') {
        return null;
    }
    const group =
        target.kind === 'source' ? target.group : target.kind === 'group' ? target.id : null;
    const same = group === dragged.group;
    let index: number;
    if (target.kind !== 'source') {
        index = same ? target.size - 1 : target.size;
    } else if (same) {
        index = getReorderDestinationIndex({
            startIndex: dragged.index,
            indexOfTarget: target.index,
            closestEdgeOfTarget: edge,
            axis: 'vertical'
        });
    } else {
        index = target.index + (edge === 'bottom' ? 1 : 0);
    }

    return same && index === dragged.index
        ? null
        : { kind: 'source', id: dragged.id, group, index };
}

// Pragmatic hands drag data back as unknown; only this table's rows carry a `place`.
function placeIn(data: Record<string | symbol, unknown>, table: string): Place | undefined {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- RowDrag sets `place` with `table`
    return data.table === table ? (data.place as Place) : undefined;
}

const helper = createColumnHelper<typeof dataTableFeatures, Row>();

function sourceCell(render: (row: Row & { kind: 'source' }) => ReactNode) {
    return ({ row }: { row: { original: Row } }) =>
        row.original.kind === 'source' ? render(row.original) : null;
}

const titleClasses =
    'inline-flex min-w-0 cursor-pointer items-center gap-1.5 font-medium text-accent underline ' +
    'decoration-transparent underline-offset-3 transition-colors duration-fast ease-default ' +
    'hover:decoration-current focus-visible:decoration-current [&>svg]:size-3.5 [&>svg]:opacity-0 ' +
    'hover:[&>svg]:opacity-100 focus-visible:[&>svg]:opacity-100';

/**
 * The Sources of a Project in their groups, then the Ungrouped ones, on the Data table. Rows
 * move by drag (a drop on a group row moves a Source into it) or by the row menu, and files
 * from the OS drop on a group row. Controlled: the feature keeps the order and runs the import.
 */
export function SourcesTable({
    groups,
    ungrouped,
    loading = false,
    empty,
    onOpenSource,
    onCollapseChange,
    onMoveSource,
    onMoveGroup,
    onImportHere,
    onDropFiles,
    onRename,
    onDelete,
    className
}: SourcesTableProps) {
    const { t } = useTranslation();
    const table = useId();
    const box = useRef<HTMLDivElement>(null);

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

    const move = useEffectEvent((next: Move) =>
        next.kind === 'group'
            ? onMoveGroup(next.id, next.index)
            : onMoveSource(next.id, next.group, next.index)
    );
    const dropFiles = useEffectEvent(onDropFiles);

    // The rows belong to the Data table, so the drag marks go on Pragmatic's elements directly.
    useEffect(() => {
        let marked: Element | undefined;
        function unmark() {
            marked?.removeAttribute('data-edge');
            marked?.removeAttribute('data-drop-target');
            marked?.removeAttribute('data-files');
            marked = undefined;
        }
        function mark(element: Element, attributes: Record<string, string>) {
            marked = element;
            for (const [name, value] of Object.entries(attributes)) {
                element.setAttribute(name, value);
            }
        }
        // The move a drop here would make, marked on the row under the pointer.
        function moveOver(location: DragLocationHistory, dragged: Place) {
            unmark();
            const target = location.current.dropTargets[0];
            const place = target && placeIn(target.data, table);
            const edge = target ? extractClosestEdge(target.data) : null;
            const next = place ? moveFor(dragged, place, edge) : null;
            if (target && next) {
                mark(target.element, edge ? { 'data-edge': edge } : { 'data-drop-target': '' });
            }

            return next;
        }
        // The group under files from the OS, marked as their drop target.
        function groupOver(location: DragLocationHistory) {
            unmark();
            const target = location.current.dropTargets[0];
            const place = target && placeIn(target.data, table);
            if (target && place?.kind === 'group') {
                mark(target.element, { 'data-drop-target': '', 'data-files': '' });

                return place.id;
            }

            return undefined;
        }
        // The Data table's scroll box, which it renders in every state.
        const scroll = box.current!.querySelector<HTMLElement>(':scope > div')!;

        return combine(
            monitorForElements({
                canMonitor: ({ source }) => placeIn(source.data, table) !== undefined,
                onDragStart: ({ source }) => {
                    source.element.setAttribute('data-dragging', '');
                    source.dragHandle?.setAttribute('data-dragging', '');
                },
                onDrag: ({ source, location }) =>
                    void moveOver(location, placeIn(source.data, table)!),
                onDrop: ({ source, location }) => {
                    source.element.removeAttribute('data-dragging');
                    source.dragHandle?.removeAttribute('data-dragging');
                    const next = moveOver(location, placeIn(source.data, table)!);
                    unmark();
                    if (next) {
                        move(next);
                    }
                }
            }),
            monitorForExternal({
                canMonitor: containsFiles,
                onDrag: ({ location }) => void groupOver(location),
                onDrop: ({ source, location }) => {
                    const group = groupOver(location);
                    unmark();
                    if (group !== undefined) {
                        dropFiles(group, getFiles({ source }));
                    }
                }
            }),
            autoScrollForElements({
                element: scroll,
                canScroll: ({ source }) => placeIn(source.data, table) !== undefined
            })
        );
    }, [table]);

    const columns = useMemo(
        () =>
            helper.columns([
                helper.display({
                    id: 'title',
                    header: t('patterns.sourcesTable.title'),
                    cell: sourceCell(({ source, place }) => (
                        <div className="flex min-w-0 items-center gap-1">
                            <RowDrag table={table} place={place} name={source.title} />
                            <button
                                type="button"
                                lang={textLang(source.title)}
                                className={titleClasses}
                                onClick={() => onOpenSource(source.id)}
                            >
                                <span className="truncate">{source.title}</span>
                                <BookOpen aria-hidden />
                            </button>
                        </div>
                    ))
                }),
                helper.display({
                    id: 'kind',
                    header: t('patterns.sourcesTable.kind'),
                    size: 150,
                    cell: sourceCell(({ source }) => (
                        <span className="text-[13px]">{source.format}</span>
                    ))
                }),
                helper.display({
                    id: 'coverage',
                    header: t('patterns.sourcesTable.coverage'),
                    size: 200,
                    cell: sourceCell(({ source }) => (
                        <CoverageCell counts={source} name={source.title} />
                    ))
                }),
                helper.display({
                    id: 'words',
                    header: t('patterns.sourcesTable.words'),
                    size: 80,
                    meta: { numeric: true },
                    cell: sourceCell(({ source }) =>
                        t('patterns.sourcesTable.number', { value: source.words })
                    )
                }),
                helper.display({
                    id: 'unknown',
                    header: t('patterns.sourcesTable.unknown'),
                    size: 80,
                    meta: { numeric: true },
                    cell: sourceCell(({ source }) =>
                        t('patterns.sourcesTable.number', { value: source.unknown })
                    )
                }),
                helper.display({
                    id: 'gap',
                    header: t('patterns.sourcesTable.gapWords'),
                    size: 96,
                    meta: { numeric: true },
                    cell: sourceCell(({ source }) => <GapCell counts={source} />)
                }),
                helper.display({
                    id: 'menu',
                    header: MenuHeader,
                    // The 28 px button and the cell's 12 px sides; the canvas's 48 clips it.
                    size: 52,
                    cell: sourceCell(({ source, place }) => (
                        <RowMenu name={source.title}>
                            <Menu.Item onClick={() => onRename('source', source.id)}>
                                {t('patterns.sourcesTable.rename')}
                            </Menu.Item>
                            <Menu.Item
                                disabled={place.index === 0}
                                onClick={() =>
                                    onMoveSource(source.id, place.group, place.index - 1)
                                }
                            >
                                {t('patterns.sourcesTable.moveUp')}
                            </Menu.Item>
                            <Menu.Item
                                disabled={place.index === place.size - 1}
                                onClick={() =>
                                    onMoveSource(source.id, place.group, place.index + 1)
                                }
                            >
                                {t('patterns.sourcesTable.moveDown')}
                            </Menu.Item>
                            <BaseMenu.SubmenuRoot>
                                <BaseMenu.SubmenuTrigger className={Menu.menuItemClasses}>
                                    {t('patterns.sourcesTable.moveTo')}
                                    <ChevronRight aria-hidden className="ml-auto" />
                                </BaseMenu.SubmenuTrigger>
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
                                                onMoveSource(
                                                    source.id,
                                                    group?.id ?? null,
                                                    group?.sources.length ?? ungrouped.length
                                                )
                                            }
                                        >
                                            {group ? (
                                                <span lang={textLang(group.name)}>
                                                    {group.name}
                                                </span>
                                            ) : (
                                                t('patterns.sourcesTable.ungrouped')
                                            )}
                                        </Menu.Item>
                                    ))}
                                </Menu.Popup>
                            </BaseMenu.SubmenuRoot>
                            <Menu.Separator />
                            <Menu.Item
                                variant="danger"
                                onClick={() => onDelete('source', source.id)}
                            >
                                {t('patterns.sourcesTable.delete')}
                            </Menu.Item>
                        </RowMenu>
                    ))
                })
            ]),
        [t, table, groups, ungrouped.length, onOpenSource, onMoveSource, onRename, onDelete]
    );

    function renderGroup(row: Row) {
        if (row.kind === 'ungrouped') {
            return (
                <td colSpan={7} className={dataTableCellClasses}>
                    <RowDrag table={table} place={row.place} />
                    {t('patterns.sourcesTable.ungrouped')}
                </td>
            );
        }
        if (row.kind === 'source') {
            return undefined;
        }
        const { group, place } = row;
        const number = (value: number) => t('patterns.sourcesTable.number', { value });

        return (
            <>
                <td colSpan={2} className={dataTableCellClasses}>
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
                <td className={cn(dataTableCellClasses, numericClasses)}>{number(group.words)}</td>
                <td className={cn(dataTableCellClasses, numericClasses)}>
                    {number(group.unknown)}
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
                            onClick={() => onMoveGroup(group.id, place.index - 1)}
                        >
                            {t('patterns.sourcesTable.moveUp')}
                        </Menu.Item>
                        <Menu.Item
                            disabled={place.index === groups.length - 1}
                            onClick={() => onMoveGroup(group.id, place.index + 1)}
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
        <div ref={box} className="contents">
            <DataTable
                label={t('patterns.sourcesTable.label')}
                className={className}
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
            />
        </div>
    );
}

/**
 * Registers the row around it with Pragmatic: as a drop target, a group row also for files,
 * and with a `name` as a row that drags by this handle. Without a name it renders nothing.
 */
function RowDrag({ table, place, name }: { table: string; place: Place; name?: string }) {
    const { t } = useTranslation();
    const anchor = useRef<HTMLElement>(null);
    const [preview, setPreview] = useState<HTMLElement | null>(null);
    const data = useEffectEvent(() => ({ table, place }));
    const handle = name !== undefined;

    useEffect(() => {
        const element = anchor.current!.closest('tr')!;
        const kind = place.kind;
        const cleanups = [
            dropTargetForElements({
                element,
                canDrop: ({ source }) => {
                    const dragged = placeIn(source.data, table);

                    return (
                        dragged?.kind === 'source' ||
                        (dragged?.kind === 'group' && kind !== 'source')
                    );
                },
                getData: ({ input, source }) =>
                    kind === 'source' || placeIn(source.data, table)?.kind === 'group'
                        ? attachClosestEdge(data(), {
                              element,
                              input,
                              allowedEdges: kind === 'source' ? ['top', 'bottom'] : ['top']
                          })
                        : data()
            })
        ];
        if (kind === 'group') {
            cleanups.push(
                dropTargetForExternal({ element, canDrop: containsFiles, getData: data })
            );
        }
        if (handle) {
            cleanups.push(
                draggable({
                    element,
                    dragHandle: anchor.current!,
                    getInitialData: data,
                    onGenerateDragPreview: ({ nativeSetDragImage }) => {
                        setCustomNativeDragPreview({
                            nativeSetDragImage,
                            getOffset: pointerOutsideOfPreview({ x: '16px', y: '8px' }),
                            render: ({ container }) => {
                                setPreview(container);

                                return () => setPreview(null);
                            }
                        });
                    }
                })
            );
        }

        return combine(...cleanups);
    }, [table, place.kind, handle]);

    if (!handle) {
        return (
            <span
                ref={element => {
                    anchor.current = element;
                }}
                hidden
            />
        );
    }

    return (
        <>
            {/* Out of the tab order: the row menu moves the row from the keyboard (WCAG 2.5.7). */}
            <DragHandle
                ref={element => {
                    anchor.current = element;
                }}
                tabIndex={-1}
                aria-label={t('patterns.sourcesTable.drag', { name })}
            />
            {preview &&
                createPortal(<DragPreview lang={textLang(name)}>{name}</DragPreview>, preview)}
        </>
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
            <span className="w-11 text-right text-[13px] tabular-nums">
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

    return t('patterns.sourcesTable.number', { value: counts.gapWords ?? 0 });
}
