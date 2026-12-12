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
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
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
}

export interface SortableListProps {
    /** One header per entry of an item's `cells`. */
    columns: ReactNode[];
    items: SortableItem[];
    onMove: (fromIndex: number, toIndex: number) => void;
    /** Adds the On column with a Switch per row. */
    onToggle?: (id: string, on: boolean) => void;
    /** Items after Move up and Move down in a row's menu. */
    renderMenu?: (item: SortableItem) => ReactNode;
    density?: TableDensity;
}

// The row index a drag carries; drop data comes back typed as unknown.
function indexIn(data: Record<string | symbol, unknown>): number {
    return typeof data.index === 'number' ? data.index : -1;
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
 * Rows that move by drag, or by Move up and Move down in the row menu (WCAG 2.5.7).
 * Controlled: the caller reorders `items` in `onMove`.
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

    useEffect(() => {
        const scroller = table.current && scrollParent(table.current);
        const ours = ({ source }: { source: { data: Record<string, unknown> } }) =>
            source.data.list === list;

        return combine(
            monitorForElements({
                canMonitor: ours,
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
                        onMove(from, to);
                    }
                }
            }),
            scroller
                ? autoScrollForElements({ element: scroller, canScroll: ours })
                : autoScrollWindowForElements({ canScroll: ours })
        );
    }, [list, onMove]);

    return (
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
                    <TableHeaderCell className="w-12">
                        <span className="sr-only">{t('ui.sortableList.menu')}</span>
                    </TableHeaderCell>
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
                        onMove={onMove}
                        onToggle={onToggle}
                        renderMenu={renderMenu}
                    />
                ))}
            </TableBody>
        </Table>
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
    const extra = renderMenu?.(item);

    useEffect(() => {
        const element = row.current!;

        return combine(
            draggable({
                element,
                dragHandle: handle.current!,
                getInitialData: () => ({ list, index }),
                onGenerateDragPreview: ({ nativeSetDragImage }) => {
                    setCustomNativeDragPreview({
                        nativeSetDragImage,
                        getOffset: pointerOutsideOfPreview({ x: '16px', y: '8px' }),
                        render: ({ container }) => {
                            setPreview(container);

                            return () => setPreview(null);
                        }
                    });
                },
                onDragStart: () => setDragging(true),
                onDrop: () => setDragging(false)
            }),
            dropTargetForElements({
                element,
                canDrop: ({ source }) => source.data.list === list,
                getData: ({ input }) =>
                    attachClosestEdge(
                        { index },
                        { element, input, allowedEdges: ['top', 'bottom'] }
                    ),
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
            })
        );
    }, [list, index]);

    return (
        <TableRow ref={row} data-dragging={dragging || undefined} data-edge={edge ?? undefined}>
            <TableCell>
                <DragHandle
                    ref={handle}
                    aria-label={t('ui.sortableList.drag', { name: item.label })}
                    data-dragging={dragging || undefined}
                />
                {preview && createPortal(<DragPreview>{item.label}</DragPreview>, preview)}
            </TableCell>
            {onToggle && (
                <TableCell>
                    <Switch
                        checked={item.on ?? false}
                        onCheckedChange={on => onToggle(item.id, on)}
                        aria-label={t('ui.sortableList.toggle', { name: item.label })}
                    />
                </TableCell>
            )}
            {item.cells.map((cell, column) => (
                // oxlint-disable-next-line react/no-array-index-key -- cells follow the fixed columns
                <TableCell key={column}>{cell}</TableCell>
            ))}
            <TableCell>
                <Menu.Root>
                    <Menu.Trigger
                        render={
                            <Button
                                variant="ghost"
                                icon={28}
                                aria-label={t('ui.sortableList.rowMenu', { name: item.label })}
                            />
                        }
                    >
                        <Ellipsis aria-hidden />
                    </Menu.Trigger>
                    <Menu.Popup
                        aria-label={t('ui.sortableList.rowMenu', { name: item.label })}
                        align="end"
                    >
                        <Menu.Item disabled={index === 0} onClick={() => onMove(index, index - 1)}>
                            <ChevronUp aria-hidden />
                            {t('ui.sortableList.moveUp')}
                        </Menu.Item>
                        <Menu.Item disabled={last} onClick={() => onMove(index, index + 1)}>
                            <ChevronDown aria-hidden />
                            {t('ui.sortableList.moveDown')}
                        </Menu.Item>
                        {extra && (
                            <>
                                <Menu.Separator />
                                {extra}
                            </>
                        )}
                    </Menu.Popup>
                </Menu.Root>
            </TableCell>
        </TableRow>
    );
}
