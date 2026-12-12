import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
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
import { containsFiles } from '@atlaskit/pragmatic-drag-and-drop/external/file';
import type { DragLocationHistory } from '@atlaskit/pragmatic-drag-and-drop/types';
import { autoScrollForElements } from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element';
import { autoScrollForExternal } from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/external';
import { attachClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/attach-closest-edge';
import { extractClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/extract-closest-edge';
import type { Edge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/types';
import { getReorderDestinationIndex } from '@atlaskit/pragmatic-drag-and-drop-hitbox/util/get-reorder-destination-index';
import { useEffect, useEffectEvent, useId, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';

import { DragHandle, DragPreview } from '@/components/ui/drag-handle';
import { droppedFiles } from '@/lib/dropped-files';
import { textLang } from '@/lib/lang';

import type { SourcesTableMove as Move, SourcesTablePlace as Place } from './sources-table';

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

const idOf = (place: Place) => (place.kind === 'ungrouped' ? '' : place.id);

// Pragmatic runs one drag per page. A row that scrolls out and back mid-drag is a new element,
// so it reads here whether it is the one in flight.
let inFlight: { table: string; kind: Place['kind']; id: string } | undefined;

type Mark = 'top' | 'bottom' | 'row' | 'files';

const markAttributes: Record<Mark, [string, string][]> = {
    top: [['data-edge', 'top']],
    bottom: [['data-edge', 'bottom']],
    row: [['data-drop-target', '']],
    files: [
        ['data-drop-target', ''],
        ['data-files', '']
    ]
};

/**
 * Watches the drags of one table: it marks the row a drop would land on, reports the move or
 * the dropped files, and scrolls the Data table's scroll box near its edges. Returns the id the
 * table's `RowDrag`s carry.
 */
export function useSourcesTableDrag(
    scrollRef: RefObject<HTMLDivElement | null>,
    onMove: (move: Move) => void,
    onDropFiles: (groupId: string, files: File[], folders: number) => void
): string {
    const table = useId();
    const move = useEffectEvent(onMove);
    const dropFiles = useEffectEvent(onDropFiles);

    // The rows belong to the Data table, so the marks go on Pragmatic's elements directly.
    useEffect(() => {
        const scroll = scrollRef.current!;
        let marked: { element: Element; mark: Mark } | undefined;
        // Drag events fire many times a second; the DOM changes only when the mark does.
        function setMark(element?: Element, mark?: Mark) {
            const next = element && mark ? { element, mark } : undefined;
            if (marked?.element === next?.element && marked?.mark === next?.mark) {
                return;
            }
            if (marked) {
                for (const [name] of markAttributes[marked.mark]) {
                    marked.element.removeAttribute(name);
                }
            }
            if (next) {
                for (const [name, value] of markAttributes[next.mark]) {
                    next.element.setAttribute(name, value);
                }
            }
            marked = next;
        }
        // The move a drop here would make, marked on the row under the pointer.
        function moveOver(location: DragLocationHistory, dragged: Place) {
            const target = location.current.dropTargets[0];
            const place = target && placeIn(target.data, table);
            const edge = target ? extractClosestEdge(target.data) : null;
            const next = place ? moveFor(dragged, place, edge) : null;
            setMark(
                next ? target?.element : undefined,
                edge === 'top' || edge === 'bottom' ? edge : 'row'
            );

            return next;
        }
        // The group under files from the OS, marked as their drop target.
        function groupOver(location: DragLocationHistory) {
            const target = location.current.dropTargets[0];
            const place = target && placeIn(target.data, table);
            const group = place?.kind === 'group' ? place.id : undefined;
            setMark(group === undefined ? undefined : target?.element, 'files');

            return group;
        }

        return combine(
            monitorForElements({
                canMonitor: ({ source }) => placeIn(source.data, table) !== undefined,
                onDragStart: ({ source }) => {
                    const place = placeIn(source.data, table)!;
                    inFlight = { table, kind: place.kind, id: idOf(place) };
                    source.element.setAttribute('data-dragging', '');
                    source.dragHandle?.setAttribute('data-dragging', '');
                },
                onDrag: ({ source, location }) =>
                    void moveOver(location, placeIn(source.data, table)!),
                onDrop: ({ source, location }) => {
                    inFlight = undefined;
                    // The row in flight may have remounted, so every mark of it goes.
                    for (const element of scroll.querySelectorAll('[data-dragging]')) {
                        element.removeAttribute('data-dragging');
                    }
                    const next = moveOver(location, placeIn(source.data, table)!);
                    setMark();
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
                    setMark();
                    if (group !== undefined) {
                        const { files, folders } = droppedFiles(source.items);

                        dropFiles(group, files, folders);
                    }
                }
            }),
            autoScrollForElements({
                element: scroll,
                canScroll: ({ source }) => placeIn(source.data, table) !== undefined
            }),
            autoScrollForExternal({ element: scroll, canScroll: containsFiles })
        );
    }, [table, scrollRef]);

    return table;
}

/**
 * Registers the row around it with Pragmatic: as a drop target, a group row also for files,
 * and with a `name` as a row that drags by this handle. Without a name it renders nothing.
 */
export function RowDrag({ table, place, name }: { table: string; place: Place; name?: string }) {
    const anchor = useRef<HTMLElement>(null);
    const [preview, setPreview] = useState<HTMLElement | null>(null);
    const data = useEffectEvent(() => ({ table, place }));
    const handle = name !== undefined;
    const id = idOf(place);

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
                            getOffset: pointerOutsideOfPreview({ x: '1rem', y: '0.5rem' }),
                            render: ({ container }) => {
                                setPreview(container);

                                return () => setPreview(null);
                            }
                        });
                    }
                })
            );
        }
        if (inFlight?.table === table && inFlight.kind === kind && inFlight.id === id) {
            element.setAttribute('data-dragging', '');
            anchor.current!.setAttribute('data-dragging', '');
        }

        return combine(...cleanups);
    }, [table, place.kind, id, handle]);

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
            {/* Hidden and out of the tab order: the row menu moves the row from the keyboard (WCAG 2.5.7). */}
            <DragHandle
                ref={element => {
                    anchor.current = element;
                }}
                aria-hidden
                tabIndex={-1}
            />
            {preview &&
                createPortal(<DragPreview lang={textLang(name)}>{name}</DragPreview>, preview)}
        </>
    );
}
