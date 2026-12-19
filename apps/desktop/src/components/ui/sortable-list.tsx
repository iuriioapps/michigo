import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import {
    draggable,
    dropTargetForElements,
    monitorForElements
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { pointerOutsideOfPreview } from '@atlaskit/pragmatic-drag-and-drop/element/pointer-outside-of-preview';
import { setCustomNativeDragPreview } from '@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview';
import {
    autoScrollForElements,
    autoScrollWindowForElements
} from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element';
import { attachClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/attach-closest-edge';
import { extractClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/extract-closest-edge';
import type { Edge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/types';
import { getReorderDestinationIndex } from '@atlaskit/pragmatic-drag-and-drop-hitbox/util/get-reorder-destination-index';
import { ChevronDown, ChevronUp, Ellipsis } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { Button } from './button';
import { DragHandle, DragPreview } from './drag-handle';
import * as Menu from './menu';
import { Switch } from './switch';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeaderCell,
    TableRow,
    type TableDensity
} from './table';

export interface SortableItem {
    id: string;
    /** The row's name in the handle, switch and menu labels and in the drag preview. */
    label: string;
    /** One node per column after the handle and switch columns. */
    cells: ReactNode[];
    /** The switch value; read only when the list has `onToggle`. */
    on?: boolean;
    /** A switch that cannot turn on, such as a source the system does not have. */
    toggleDisabled?: boolean;
    /** False for a row that keeps its place: no drag and no Move up or Move down. */
    canMove?: boolean;
}

export interface SortableListProps {
    /** One header per entry of an item's `cells`. */
    columns: ReactNode[];
    items: SortableItem[];
    onMove: (fromIndex: number, toIndex: number) => void;
    /** Adds the On column with a Switch per row. */
    onToggle?: (id: string, on: boolean) => void;
    /** Items after Move up and Move down in a row's menu, which the drag handle opens. */
    renderMenu?: (item: SortableItem) => ReactNode;
    density?: TableDensity;
}

// The row index a drag carries; drop data comes back typed as unknown.
function indexIn(data: Record<string | symbol, unknown>): number {
    return typeof data.index === 'number' ? data.index : -1;
}

// Marks the drag data of every Sortable list, so one auto-scroll serves them all.
const sortable = Symbol('sortable list');

// The auto-scroll of each scroll box (or of the window), with the count of lists inside it.
// A second registration on one element would replace the first.
const scrollers = new Map<HTMLElement | Window, { lists: number; cleanup: () => void }>();

function autoScroll(element: HTMLElement | null): () => void {
    const key = element ?? window;
    let entry = scrollers.get(key);
    if (!entry) {
        const canScroll = ({ source }: { source: { data: Record<string | symbol, unknown> } }) =>
            source.data[sortable] === true;
        entry = {
            lists: 0,
            cleanup: element
                ? autoScrollForElements({ element, canScroll })
                : autoScrollWindowForElements({ canScroll })
        };
        scrollers.set(key, entry);
    }
    const registered = entry;
    registered.lists += 1;

    return () => {
        registered.lists -= 1;
        if (registered.lists === 0) {
            registered.cleanup();
            scrollers.delete(key);
        }
    };
}

function scrollParent(element: HTMLElement): HTMLElement | null {
    for (let node = element.parentElement; node; node = node.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(node).overflowY)) {
            return node;
        }
    }

    return null;
}

/**
 * Rows that move by drag, or by Move up and Move down in the menu of the drag handle
 * (WCAG 2.5.7). A live region announces the new place. Controlled: the caller reorders
 * `items` in `onMove`.
 */
export function SortableList({
    columns,
    items,
    onMove,
    onToggle,
    renderMenu,
    density
}: SortableListProps) {
    const { t } = useTranslation();
    const list = useId();
    const table = useRef<HTMLTableElement>(null);
    const [announcement, setAnnouncement] = useState('');

    function move(from: number, to: number) {
        onMove(from, to);
        setAnnouncement(
            t('ui.sortableList.moved', {
                name: items[from]!.label,
                position: to + 1,
                count: items.length
            })
        );
    }

    const drop = useEffectEvent(move);

    useEffect(() => {
        return combine(
            monitorForElements({
                canMonitor: ({ source }) => source.data.list === list,
                onDrop: ({ source, location }) => {
                    const target = location.current.dropTargets[0];
                    if (!target) {
                        return;
                    }
                    const from = indexIn(source.data);
                    const to = getReorderDestinationIndex({
                        startIndex: from,
                        indexOfTarget: indexIn(target.data),
                        closestEdgeOfTarget: extractClosestEdge(target.data),
                        axis: 'vertical'
                    });
                    if (to !== from) {
                        drop(from, to);
                    }
                }
            }),
            autoScroll(table.current && scrollParent(table.current))
        );
    }, [list]);

    return (
        <>
            <Table ref={table} density={density}>
                <TableHead>
                    <tr>
                        <TableHeaderCell className="w-11">
                            <span className="sr-only">{t('ui.sortableList.order')}</span>
                        </TableHeaderCell>
                        {onToggle && (
                            <TableHeaderCell className="w-14">
                                {t('ui.sortableList.on')}
                            </TableHeaderCell>
                        )}
                        {columns.map((column, index) => (
                            // oxlint-disable-next-line react/no-array-index-key -- columns are fixed in order
                            <TableHeaderCell key={index}>{column}</TableHeaderCell>
                        ))}
                    </tr>
                </TableHead>
                <TableBody>
                    {items.map((item, index) => (
                        <SortableRow
                            key={item.id}
                            list={list}
                            item={item}
                            index={index}
                            last={index === items.length - 1}
                            onMove={move}
                            onToggle={onToggle}
                            renderMenu={renderMenu}
                        />
                    ))}
                </TableBody>
            </Table>
            <output className="sr-only">{announcement}</output>
        </>
    );
}

interface SortableRowProps extends Pick<SortableListProps, 'onMove' | 'onToggle' | 'renderMenu'> {
    list: string;
    item: SortableItem;
    index: number;
    last: boolean;
}

function SortableRow({ list, item, index, last, onMove, onToggle, renderMenu }: SortableRowProps) {
    const { t } = useTranslation();
    const row = useRef<HTMLTableRowElement>(null);
    const handle = useRef<HTMLButtonElement>(null);
    const [dragging, setDragging] = useState(false);
    const [edge, setEdge] = useState<Edge | null>(null);
    const [preview, setPreview] = useState<HTMLElement | null>(null);
    const canMove = item.canMove ?? true;
    const extra = renderMenu?.(item);
    const menuName = canMove
        ? t('ui.sortableList.reorder', { name: item.label })
        : t('ui.sortableList.rowMenu', { name: item.label });

    useEffect(() => {
        const element = row.current!;
        const target = dropTargetForElements({
            element,
            canDrop: ({ source }) => source.data.list === list,
            getData: ({ input }) =>
                attachClosestEdge({ index }, { element, input, allowedEdges: ['top', 'bottom'] }),
            onDrag: ({ self, source }) => {
                const from = indexIn(source.data);
                const closest = extractClosestEdge(self.data);
                // No line where the drop would leave the row in place.
                const stays =
                    index === from ||
                    (closest === 'bottom' && index === from - 1) ||
                    (closest === 'top' && index === from + 1);
                setEdge(stays ? null : closest);
            },
            onDragLeave: () => setEdge(null),
            onDrop: () => setEdge(null)
        });
        if (!canMove) {
            return target;
        }

        return combine(
            draggable({
                element,
                dragHandle: handle.current!,
                getInitialData: () => ({ [sortable]: true, list, index }),
                onGenerateDragPreview: ({ nativeSetDragImage }) => {
                    setCustomNativeDragPreview({
                        nativeSetDragImage,
                        getOffset: pointerOutsideOfPreview({ x: '1rem', y: '0.5rem' }),
                        render: ({ container }) => {
                            setPreview(container);

                            return () => setPreview(null);
                        }
                    });
                },
                onDragStart: () => setDragging(true),
                onDrop: () => setDragging(false)
            }),
            target
        );
    }, [list, index, canMove]);

    return (
        <TableRow ref={row} data-dragging={dragging || undefined} data-edge={edge ?? undefined}>
            <TableCell>
                {(canMove || extra) && (
                    <Menu.Root>
                        <Menu.Trigger
                            ref={handle}
                            render={
                                canMove ? (
                                    <DragHandle data-dragging={dragging || undefined} />
                                ) : (
                                    <Button variant="ghost" icon={28} />
                                )
                            }
                            aria-label={menuName}
                            // A press opens nothing, so it can start a drag; the click opens.
                            onPointerDown={event => event.preventBaseUIHandler()}
                            onMouseDown={event => event.preventBaseUIHandler()}
                        >
                            {!canMove && <Ellipsis aria-hidden />}
                        </Menu.Trigger>
                        <Menu.Popup aria-label={menuName}>
                            {canMove && (
                                <>
                                    <Menu.Item
                                        disabled={index === 0}
                                        onClick={() => onMove(index, index - 1)}
                                    >
                                        <ChevronUp aria-hidden />
                                        {t('ui.sortableList.moveUp')}
                                    </Menu.Item>
                                    <Menu.Item
                                        disabled={last}
                                        onClick={() => onMove(index, index + 1)}
                                    >
                                        <ChevronDown aria-hidden />
                                        {t('ui.sortableList.moveDown')}
                                    </Menu.Item>
                                </>
                            )}
                            {canMove && extra && <Menu.Separator />}
                            {extra}
                        </Menu.Popup>
                    </Menu.Root>
                )}
                {preview && createPortal(<DragPreview>{item.label}</DragPreview>, preview)}
            </TableCell>
            {onToggle && (
                <TableCell>
                    <Switch
                        checked={item.on ?? false}
                        disabled={item.toggleDisabled}
                        onCheckedChange={on => onToggle(item.id, on)}
                        aria-label={t('ui.sortableList.toggle', { name: item.label })}
                    />
                </TableCell>
            )}
            {item.cells.map((cell, column) => (
                // oxlint-disable-next-line react/no-array-index-key -- cells follow the fixed columns
                <TableCell key={column}>{cell}</TableCell>
            ))}
        </TableRow>
    );
}
