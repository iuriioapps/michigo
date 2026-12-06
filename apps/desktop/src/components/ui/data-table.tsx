// oxlint-disable jsx-a11y/control-has-associated-label -- it takes a <td> for a control; this table is not a grid
import {
    columnSizingFeature,
    columnVisibilityFeature,
    rowSortingFeature,
    tableFeatures,
    useTable,
    type CellData,
    type ColumnDef,
    type ColumnSort,
    type RowData,
    type SortingState,
    type TableFeatures,
    type ColumnVisibilityState
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useEffectEvent, useMemo, useRef, type Key, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

import { Checkbox } from './checkbox';
import {
    numericClasses,
    rowClasses,
    stickyHeadClasses,
    tableClasses,
    tdClasses,
    thClasses
} from './table';

declare module '@tanstack/react-table' {
    interface ColumnMeta<
        in out TFeatures extends TableFeatures,
        in out TData extends RowData,
        TValue extends CellData = CellData
    > {
        /** Right-aligned digits, on the header and the cells. */
        numeric?: boolean;
    }
}

/** Column visibility and sizing, and the sort state; the sort itself runs in the storage worker. */
export const dataTableFeatures = tableFeatures({
    columnVisibilityFeature,
    columnSizingFeature,
    rowSortingFeature
});

// oxlint-disable-next-line typescript/no-explicit-any -- each column has its own value type, as in TanStack's `helper.columns()`
export type DataTableColumn<TRow extends RowData> = ColumnDef<typeof dataTableFeatures, TRow, any>;

export type DataTableSort = ColumnSort;

/** A set of ids, or every row matching the query except some ids, so rows never loaded count. */
export type DataTableSelection =
    | { kind: 'ids'; ids: ReadonlySet<string> }
    | { kind: 'all'; except: ReadonlySet<string> };

// Fixed sizes by item kind, so nothing is measured: 8 + the 28 px Play button + 8 + a 1 px rule.
const ROW_HEIGHT = 45;
const GAP_HEIGHT = 24;
const OVERSCAN = 10;

/** A 45 px cell, for the cells a group row renders itself. */
export const dataTableCellClasses = cn(tdClasses(), 'h-[45px] truncate');
const openClasses =
    'aria-[current=true]:[&>td]:bg-muted ' +
    'aria-[current=true]:[&>td:first-child]:shadow-[inset_2px_0_0_var(--color-primary)]';
const sortClasses =
    'relative inline-flex cursor-pointer items-center gap-1 hover:text-heading ' +
    'after:absolute after:-inset-1 [&_svg]:size-3';
const skeletonWidths = ['w-24', 'w-16', 'w-32'] as const;

const noVisibility: ColumnVisibilityState = {};
// Unsets TanStack's default size of 150, so a column without `size` takes the free width.
const defaultColumn = { enableSorting: false, size: undefined };

export interface DataTableProps<TRow extends RowData> {
    /** The accessible name of the table. */
    label: string;
    /** Column definitions; a column sorts when it sets `enableSorting`, and flexes without `size`. */
    columns: readonly DataTableColumn<TRow>[];
    /** Rows matching the query, loaded or not; undefined while the first page loads. */
    rowCount: number | undefined;
    /** The row at an index of the current sort, or undefined while its page loads. */
    getRow: (index: number) => TRow | undefined;
    getRowId: (row: TRow) => string;
    /** The name a row's checkbox reads, as in "Select 魔法". */
    getRowName: (row: TRow) => string;
    /** The rendered rows with the overscan, `end` exclusive, so the caller can fetch their pages. */
    onRangeChange?: (start: number, end: number) => void;
    /** Columns to hide, by id; a view with the side panel open keeps only its key columns. */
    columnVisibility?: ColumnVisibilityState;
    sort?: DataTableSort;
    /** A sort header was pressed; the caller sorts and sends the rows again. */
    onSortChange?: (sort: DataTableSort) => void;
    /** With a selection, a checkbox column leads the table. */
    selection?: DataTableSelection;
    onSelectionChange?: (selection: DataTableSelection) => void;
    /** The row shown in the side panel. */
    openRowId?: string;
    /** The cells of a group row, or undefined for a data row. */
    renderGroup?: (row: TRow) => ReactNode;
    /** The Gap words line, drawn after the first `after` rows. */
    gap?: { after: number; label: ReactNode };
    /** Shown instead of the table when no row matches: the empty or the no-match state. */
    empty?: ReactNode;
    /** Read by a polite live region after each change, such as "1,061 words match". */
    summary?: string;
    /** Layout only; the scroll box needs a height. */
    className?: string;
}

function isSelected(selection: DataTableSelection, id: string): boolean {
    return selection.kind === 'ids' ? selection.ids.has(id) : !selection.except.has(id);
}

/**
 * A virtualized table for long lists whose rows arrive in pages. Rows outside the scroll box
 * are left out of the DOM, so the table carries `aria-rowcount` and each row `aria-rowindex`.
 */
export function DataTable<TRow extends RowData>({
    label,
    columns,
    rowCount,
    getRow,
    getRowId,
    getRowName,
    onRangeChange,
    columnVisibility = noVisibility,
    sort,
    onSortChange,
    selection,
    onSelectionChange,
    openRowId,
    renderGroup,
    gap,
    empty,
    summary,
    className
}: DataTableProps<TRow>) {
    const { t } = useTranslation();
    const scrollRef = useRef<HTMLDivElement>(null);
    const loading = rowCount === undefined;
    const total = rowCount ?? 0;
    const gapAt = gap === undefined || gap.after >= total ? -1 : gap.after;
    // An item of the virtual list is a row, or the Gap words line at `gapAt`.
    const toRow = (item: number) => (gapAt >= 0 && item > gapAt ? item - 1 : item);

    // oxlint-disable-next-line react/incompatible-library -- no React Compiler here; the table re-renders on scroll by design
    const virtualizer = useVirtualizer({
        count: total + (gapAt >= 0 ? 1 : 0),
        getScrollElement: () => scrollRef.current,
        estimateSize: item => (item === gapAt ? GAP_HEIGHT : ROW_HEIGHT),
        overscan: OVERSCAN,
        useFlushSync: false
    });
    const items = virtualizer.getVirtualItems();

    const windowRows = useMemo(
        () =>
            items.flatMap(item => {
                const row = item.index === gapAt ? undefined : getRow(toRow(item.index));

                return row === undefined ? [] : [row];
            }),
        // oxlint-disable-next-line react/exhaustive-deps -- toRow only reads gapAt
        [items, gapAt, getRow]
    );

    const sorting = useMemo<SortingState>(() => (sort === undefined ? [] : [sort]), [sort]);
    const table = useTable({
        features: dataTableFeatures,
        columns,
        data: windowRows,
        getRowId,
        defaultColumn,
        manualSorting: true,
        enableMultiSort: false,
        enableSortingRemoval: false,
        state: { sorting, columnVisibility },
        onSortingChange: updater => {
            const next = typeof updater === 'function' ? updater(sorting) : updater;
            if (next[0] !== undefined) {
                onSortChange?.(next[0]);
            }
        }
    });
    const { rowsById } = table.getRowModel();
    const visibleColumns = table.getVisibleLeafColumns();
    const columnCount = visibleColumns.length + (selection === undefined ? 0 : 1);

    const start = items.length === 0 ? 0 : toRow(items[0]!.index);
    const end = items.length === 0 ? 0 : toRow(items.at(-1)!.index) + 1;
    const reportRange = useEffectEvent(() => onRangeChange?.(start, end));
    useEffect(() => {
        if (end > 0) {
            reportRange();
        }
    }, [start, end]);

    const selectedCount =
        selection === undefined
            ? 0
            : selection.kind === 'ids'
              ? selection.ids.size
              : total - selection.except.size;

    function toggle(id: string) {
        if (selection === undefined) {
            return;
        }
        const ids = new Set(selection.kind === 'ids' ? selection.ids : selection.except);
        if (!ids.delete(id)) {
            ids.add(id);
        }
        onSelectionChange?.(
            selection.kind === 'ids' ? { kind: 'ids', ids } : { kind: 'all', except: ids }
        );
    }

    function placeholder(key: Key, index: number | undefined) {
        return (
            <tr key={key} aria-rowindex={index === undefined ? undefined : index + 2} aria-busy>
                {selection === undefined ? null : (
                    <td className={dataTableCellClasses}>
                        <span className="block h-2.5 w-4 rounded-sm bg-muted" />
                    </td>
                )}
                {visibleColumns.map((column, c) => (
                    <td key={column.id} className={dataTableCellClasses}>
                        <span
                            className={cn(
                                'block h-2.5 max-w-full rounded-sm bg-muted',
                                column.columnDef.meta?.numeric === true
                                    ? 'ml-auto w-8'
                                    : skeletonWidths[((index ?? 0) + c) % skeletonWidths.length]
                            )}
                        />
                    </td>
                ))}
            </tr>
        );
    }

    const top = items[0]?.start ?? 0;
    const bottom = virtualizer.getTotalSize() - (items.at(-1)?.end ?? 0);

    return (
        <div ref={scrollRef} className={cn('overflow-auto', className)}>
            <output className="sr-only">{summary}</output>
            {rowCount === 0 ? (
                empty
            ) : (
                <table
                    aria-label={label}
                    aria-rowcount={loading ? undefined : total + 1}
                    aria-busy={loading || undefined}
                    className={cn(tableClasses, 'table-fixed')}
                >
                    <colgroup>
                        {selection === undefined ? null : <col className="w-11" />}
                        {visibleColumns.map(column => (
                            <col
                                key={column.id}
                                style={{
                                    width:
                                        column.columnDef.size === undefined
                                            ? undefined
                                            : column.getSize()
                                }}
                            />
                        ))}
                    </colgroup>
                    <thead className={stickyHeadClasses}>
                        <tr aria-rowindex={1}>
                            {selection === undefined ? null : (
                                <th className={thClasses()}>
                                    <Checkbox
                                        aria-label={
                                            loading
                                                ? t('ui.dataTable.selectAll')
                                                : t('ui.dataTable.selectAllCount', {
                                                      selected: selectedCount,
                                                      count: total
                                                  })
                                        }
                                        disabled={loading}
                                        checked={total > 0 && selectedCount === total}
                                        indeterminate={selectedCount > 0 && selectedCount < total}
                                        onCheckedChange={checked =>
                                            onSelectionChange?.(
                                                checked
                                                    ? { kind: 'all', except: new Set() }
                                                    : { kind: 'ids', ids: new Set() }
                                            )
                                        }
                                    />
                                </th>
                            )}
                            {table.getHeaderGroups()[0]?.headers.map(header => {
                                const { column } = header;
                                const sorted = column.getIsSorted();

                                return (
                                    <th
                                        key={header.id}
                                        aria-sort={
                                            sorted === false
                                                ? undefined
                                                : sorted === 'asc'
                                                  ? 'ascending'
                                                  : 'descending'
                                        }
                                        className={cn(
                                            thClasses(),
                                            '[&[aria-sort]]:text-heading',
                                            column.columnDef.meta?.numeric === true
                                                ? numericClasses
                                                : ''
                                        )}
                                    >
                                        {column.getCanSort() ? (
                                            <button
                                                type="button"
                                                className={sortClasses}
                                                onClick={column.getToggleSortingHandler()}
                                            >
                                                <table.FlexRender header={header} />
                                                {sorted === 'asc' ? (
                                                    <ChevronUp aria-hidden />
                                                ) : null}
                                                {sorted === 'desc' ? (
                                                    <ChevronDown aria-hidden />
                                                ) : null}
                                            </button>
                                        ) : (
                                            <table.FlexRender header={header} />
                                        )}
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? [0, 1, 2].map(key => placeholder(key, undefined)) : null}
                        {top > 0 ? (
                            <tr aria-hidden>
                                <td colSpan={columnCount} style={{ height: top }} />
                            </tr>
                        ) : null}
                        {items.map(item => {
                            if (item.index === gapAt) {
                                return (
                                    <tr key="gap" aria-hidden className={rowClasses('gapnote')}>
                                        <td
                                            colSpan={columnCount}
                                            className={cn(tdClasses(), 'h-6')}
                                        >
                                            {gap?.label}
                                        </td>
                                    </tr>
                                );
                            }
                            const index = toRow(item.index);
                            const original = getRow(index);
                            if (original === undefined) {
                                return placeholder(item.key, index);
                            }
                            const id = getRowId(original);
                            const row = rowsById[id];
                            const group = renderGroup?.(original);
                            const selected =
                                selection === undefined ? undefined : isSelected(selection, id);

                            return (
                                <tr
                                    key={item.key}
                                    aria-rowindex={index + 2}
                                    aria-selected={selected || undefined}
                                    aria-current={id === openRowId || undefined}
                                    className={cn(
                                        rowClasses(
                                            group === undefined
                                                ? index === gapAt - 1
                                                    ? 'cut'
                                                    : 'default'
                                                : 'group'
                                        ),
                                        openClasses
                                    )}
                                >
                                    {selected === undefined ? null : (
                                        <td className={dataTableCellClasses}>
                                            <Checkbox
                                                aria-label={t('ui.dataTable.selectRow', {
                                                    name: getRowName(original)
                                                })}
                                                checked={selected}
                                                onCheckedChange={() => toggle(id)}
                                            />
                                        </td>
                                    )}
                                    {group ??
                                        row?.getVisibleCells().map(cell => (
                                            <td
                                                key={cell.id}
                                                className={cn(
                                                    dataTableCellClasses,
                                                    cell.column.columnDef.meta?.numeric === true
                                                        ? numericClasses
                                                        : ''
                                                )}
                                            >
                                                <table.FlexRender cell={cell} />
                                            </td>
                                        ))}
                                </tr>
                            );
                        })}
                        {bottom > 0 ? (
                            <tr aria-hidden>
                                <td colSpan={columnCount} style={{ height: bottom }} />
                            </tr>
                        ) : null}
                    </tbody>
                </table>
            )}
        </div>
    );
}
