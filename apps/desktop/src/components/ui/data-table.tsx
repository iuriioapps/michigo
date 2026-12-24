import {
    columnSizingFeature,
    columnVisibilityFeature,
    FlexRender,
    rowSortingFeature,
    tableFeatures,
    useTable,
    type CellData,
    type Column,
    type ColumnDef,
    type ColumnSort,
    type Row,
    type RowData,
    type SortingState,
    type TableFeatures,
    type ColumnVisibilityState
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
    memo,
    useCallback,
    useEffect,
    useEffectEvent,
    useId,
    useImperativeHandle,
    useMemo,
    useRef,
    type ReactNode,
    type Ref
} from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

import { Checkbox } from './checkbox';
import { numericClasses, rowClasses, stickyHeadClasses, tdClasses, thClasses } from './table';
import * as Tooltip from './tooltip';

declare module '@tanstack/react-table' {
    interface ColumnMeta<
        in out TFeatures extends TableFeatures,
        in out TData extends RowData,
        TValue extends CellData = CellData
    > {
        /** Right-aligned digits, on the header and the cells. */
        numeric?: boolean;
        /** A tooltip on the header, which also describes it to screen readers. */
        hint?: ReactNode;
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

// Fixed sizes by item kind, so nothing is measured: 8 + the 28 px Play button + 8 + a 1 px rule,
// 4 + an 18 px line + 4 for the Gap words line, and 8 + 18 + 8 + 1 for the header. Separate
// borders keep each rule inside its own row; collapsed ones share the 2 px cut rule between the
// cut row and the Gap words line.
// px, not rem: the virtualizer places rows with these numbers, so the cells must match them.
const ROW_HEIGHT = 45;
const GAP_HEIGHT = 26;
const HEAD_HEIGHT = 35;
const OVERSCAN = 10;
const tableBase = 'w-full table-fixed border-separate border-spacing-0';

/** A 45 px cell, for the cells a group row renders itself. */
export const dataTableCellClasses = cn(tdClasses(), 'h-[45px] truncate');
const headCellClasses = cn(thClasses(), 'h-[35px]');
const gapCellClasses = cn(tdClasses(), 'h-[26px] truncate');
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
    /** The row to scroll into view. Each new object scrolls again. */
    reveal?: { readonly index: number };
    /**
     * The cells of a group row, or undefined for a data row. A group row has no checkbox;
     * `colSpan` counts every column, the checkbox column included.
     */
    renderGroup?: (row: TRow, colSpan: number) => ReactNode;
    /**
     * The Gap words line, drawn after the first `after` rows. It is hidden from screen readers;
     * the last row above it reads "Last Gap word" instead, with the Coverage `target` if given.
     */
    gap?: { after: number; label: ReactNode; target?: number };
    /** Shown instead of the table when no row matches: the empty or the no-match state. */
    empty?: ReactNode;
    /** Read by a polite live region after each change, such as "1,061 words match". */
    summary?: string;
    /** Layout only; the scroll box needs a height. */
    className?: string;
    /** Pixels below which the table scrolls sideways, so a column without a size keeps room. */
    minWidth?: number;
    /** Receives the scroll box, for an auto-scroll during a drag. */
    scrollRef?: Ref<HTMLDivElement | null>;
}

function isSelected(selection: DataTableSelection, id: string): boolean {
    return selection.kind === 'ids' ? selection.ids.has(id) : !selection.except.has(id);
}

interface DataRowProps<TRow extends RowData> {
    /** Undefined while its page loads, for a placeholder. */
    row: Row<typeof dataTableFeatures, TRow> | undefined;
    /** Undefined for the placeholders of the first page. */
    index: number | undefined;
    columns: Column<typeof dataTableFeatures, TRow>[];
    selected: boolean | undefined;
    current: boolean;
    /** Set on the last Gap word only. */
    cutLabel: string | undefined;
    colSpan: number;
    getRowName: (row: TRow) => string;
    renderGroup: DataTableProps<TRow>['renderGroup'];
    onToggle: (id: string) => void;
}

function DataRowView<TRow extends RowData>({
    row,
    index,
    columns,
    selected,
    current,
    cutLabel,
    colSpan,
    getRowName,
    renderGroup,
    onToggle
}: DataRowProps<TRow>) {
    const { t } = useTranslation();

    if (row === undefined) {
        return (
            <tr aria-rowindex={index === undefined ? undefined : index + 2} aria-busy>
                {selected === undefined ? null : (
                    // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- a skeleton of the checkbox cell
                    <td className={dataTableCellClasses}>
                        <span className="block h-2.5 w-4 rounded-sm bg-muted" />
                    </td>
                )}
                {columns.map((column, c) => (
                    // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- a skeleton of a cell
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
    const group = renderGroup?.(row.original, colSpan);

    return (
        <tr
            aria-rowindex={index === undefined ? undefined : index + 2}
            aria-selected={(group === undefined && selected) || undefined}
            aria-current={current || undefined}
            className={cn(
                rowClasses(
                    group === undefined ? (cutLabel === undefined ? 'default' : 'cut') : 'group'
                ),
                openClasses
            )}
        >
            {group ?? (
                <>
                    {selected === undefined ? null : (
                        <td className={dataTableCellClasses}>
                            <Checkbox
                                aria-label={t('ui.dataTable.selectRow', {
                                    name: getRowName(row.original)
                                })}
                                checked={selected}
                                onCheckedChange={() => onToggle(row.id)}
                            />
                        </td>
                    )}
                    {row.getVisibleCells().map((cell, c) => (
                        <td
                            key={cell.id}
                            className={cn(
                                dataTableCellClasses,
                                cell.column.columnDef.meta?.numeric === true ? numericClasses : ''
                            )}
                        >
                            <FlexRender cell={cell} />
                            {c === 0 && cutLabel !== undefined ? (
                                <span className="sr-only">{cutLabel}</span>
                            ) : null}
                        </td>
                    ))}
                </>
            )}
        </tr>
    );
}

// A range change re-renders only the rows that entered: TanStack rebuilds its Row objects with
// every window, so a row compares by the data it draws.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo() drops the type parameter
const DataRow = memo(
    DataRowView,
    <TRow extends RowData>(a: DataRowProps<TRow>, b: DataRowProps<TRow>) =>
        a.row?.original === b.row?.original &&
        a.index === b.index &&
        a.columns === b.columns &&
        a.selected === b.selected &&
        a.current === b.current &&
        a.cutLabel === b.cutLabel &&
        a.colSpan === b.colSpan &&
        a.getRowName === b.getRowName &&
        a.renderGroup === b.renderGroup &&
        a.onToggle === b.onToggle
) as typeof DataRowView;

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
    reveal,
    renderGroup,
    gap,
    empty,
    summary,
    className,
    minWidth,
    scrollRef
}: DataTableProps<TRow>) {
    const { t } = useTranslation();
    const hintId = useId();
    const boxRef = useRef<HTMLDivElement>(null);
    useImperativeHandle<HTMLDivElement | null, HTMLDivElement | null>(
        scrollRef,
        () => boxRef.current,
        []
    );
    const loading = rowCount === undefined;
    const total = rowCount ?? 0;
    const gapAt = gap === undefined || gap.after >= total ? -1 : gap.after;
    // An item of the virtual list is a row, or the Gap words line at `gapAt`.
    const toRow = (item: number) => (gapAt >= 0 && item > gapAt ? item - 1 : item);
    // By id, so a focused control or an open menu stays with its row when rows shift. A new key
    // function also makes the virtualizer add up the sizes again, as a moved Gap words line needs.
    const getItemKey = useCallback(
        (item: number) => {
            if (item === gapAt) {
                return 'gap';
            }
            const index = gapAt >= 0 && item > gapAt ? item - 1 : item;
            const row = getRow(index);

            return row === undefined ? `index:${index}` : getRowId(row);
        },
        [gapAt, getRow, getRowId]
    );

    // oxlint-disable-next-line react/incompatible-library -- no React Compiler here; the table re-renders on scroll by design
    const virtualizer = useVirtualizer({
        count: total + (gapAt >= 0 ? 1 : 0),
        getScrollElement: () => boxRef.current,
        getItemKey,
        estimateSize: item => (item === gapAt ? GAP_HEIGHT : ROW_HEIGHT),
        // The rows start under the sticky header, in the same scroll box.
        scrollMargin: HEAD_HEIGHT,
        scrollPaddingStart: HEAD_HEIGHT,
        overscan: OVERSCAN,
        useFlushSync: false
    });
    const items = virtualizer.getVirtualItems();
    const scrollToRow = useEffectEvent((index: number) => {
        virtualizer.scrollToIndex(gapAt >= 0 && index >= gapAt ? index + 1 : index);
    });
    useEffect(() => {
        if (reveal !== undefined) {
            scrollToRow(reveal.index);
        }
    }, [reveal]);
    const hasSelection = selection !== undefined;

    // Read on every render, so a page that arrives behind the same `getRow` shows.
    const windowRows = items.map(item =>
        item.index === gapAt ? undefined : getRow(toRow(item.index))
    );
    const data = windowRows.filter(row => row !== undefined);

    const sorting = useMemo<SortingState>(() => (sort === undefined ? [] : [sort]), [sort]);
    const table = useTable({
        features: dataTableFeatures,
        columns,
        data,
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
    const columnCount = visibleColumns.length + (hasSelection ? 1 : 0);

    const start = items.length === 0 ? 0 : toRow(items[0]!.index);
    const end = items.length === 0 ? 0 : toRow(items.at(-1)!.index + 1);
    const reportRange = useEffectEvent(() => onRangeChange?.(start, end));
    useEffect(() => {
        if (end > 0) {
            reportRange();
        }
    }, [start, end]);

    const selectedCount = hasSelection
        ? selection.kind === 'ids'
            ? selection.ids.size
            : total - selection.except.size
        : 0;

    const onToggle = useCallback(
        (id: string) => {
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
        },
        [selection, onSelectionChange]
    );
    const cutLabel =
        gapAt < 0
            ? undefined
            : gap?.target === undefined
              ? t('ui.dataTable.lastGapWord')
              : t('ui.dataTable.lastGapWordTarget', { target: gap.target });
    const rowProps = {
        columns: visibleColumns,
        colSpan: columnCount,
        getRowName,
        renderGroup,
        onToggle
    };

    const top = (items[0]?.start ?? HEAD_HEIGHT) - HEAD_HEIGHT;
    const bottom = virtualizer.getTotalSize() - ((items.at(-1)?.end ?? HEAD_HEIGHT) - HEAD_HEIGHT);

    return (
        <div ref={boxRef} className={cn('overflow-auto', className)}>
            <output className="sr-only">{summary}</output>
            {rowCount === 0 ? (
                empty
            ) : (
                <table
                    aria-label={label}
                    aria-rowcount={loading ? undefined : total + 1}
                    aria-busy={loading || undefined}
                    className={tableBase}
                    style={minWidth === undefined ? undefined : { minWidth }}
                >
                    <colgroup>
                        {hasSelection ? <col className="w-11" /> : null}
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
                            {hasSelection ? (
                                <th className={headCellClasses}>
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
                            ) : null}
                            {table.getHeaderGroups()[0]?.headers.map(header => {
                                const { column } = header;
                                const sorted = column.getIsSorted();
                                const sortable = column.getCanSort();
                                const hint = column.columnDef.meta?.hint;
                                const sortProps = {
                                    className: sortClasses,
                                    onClick: column.getToggleSortingHandler()
                                };
                                const name = (
                                    <>
                                        <FlexRender header={header} />
                                        {sorted === 'asc' ? <ChevronUp aria-hidden /> : null}
                                        {sorted === 'desc' ? <ChevronDown aria-hidden /> : null}
                                    </>
                                );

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
                                            headCellClasses,
                                            '[&[aria-sort]]:text-heading',
                                            column.columnDef.meta?.numeric === true
                                                ? numericClasses
                                                : ''
                                        )}
                                    >
                                        {hint === undefined ? (
                                            sortable ? (
                                                <button type="button" {...sortProps}>
                                                    {name}
                                                </button>
                                            ) : (
                                                name
                                            )
                                        ) : (
                                            // A Tooltip inside the sort button would nest a button, so the button is the trigger.
                                            <Tooltip.Root>
                                                <Tooltip.Trigger
                                                    // The trigger is a button by default.
                                                    render={sortable ? undefined : <span />}
                                                    {...(sortable
                                                        ? { type: 'button', ...sortProps }
                                                        : { tabIndex: 0 })}
                                                    aria-describedby={`${hintId}-${column.id}`}
                                                >
                                                    {name}
                                                </Tooltip.Trigger>
                                                <Tooltip.Popup>{hint}</Tooltip.Popup>
                                                {/* Hidden, not sr-only, so the header's name stays the column name. */}
                                                <span id={`${hintId}-${column.id}`} hidden>
                                                    {hint}
                                                </span>
                                            </Tooltip.Root>
                                        )}
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {loading
                            ? [0, 1, 2].map(key => (
                                  <DataRow
                                      key={key}
                                      row={undefined}
                                      index={undefined}
                                      selected={hasSelection ? false : undefined}
                                      current={false}
                                      cutLabel={undefined}
                                      {...rowProps}
                                  />
                              ))
                            : null}
                        {top > 0 ? (
                            <tr aria-hidden>
                                {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- a spacer for the rows above the window */}
                                <td colSpan={columnCount} style={{ height: top }} />
                            </tr>
                        ) : null}
                        {items.map((item, i) => {
                            if (item.index === gapAt) {
                                return (
                                    <tr key="gap" aria-hidden className={rowClasses('gapnote')}>
                                        <td colSpan={columnCount} className={gapCellClasses}>
                                            {gap?.label}
                                        </td>
                                    </tr>
                                );
                            }
                            const index = toRow(item.index);
                            const original = windowRows[i];
                            const row =
                                original === undefined ? undefined : rowsById[getRowId(original)];

                            return (
                                <DataRow
                                    // Read now, as a page that arrived since leaves `item.key` stale.
                                    key={getItemKey(item.index)}
                                    row={row}
                                    index={index}
                                    selected={
                                        hasSelection
                                            ? row !== undefined && isSelected(selection, row.id)
                                            : undefined
                                    }
                                    current={row !== undefined && row.id === openRowId}
                                    cutLabel={index === gapAt - 1 ? cutLabel : undefined}
                                    {...rowProps}
                                />
                            );
                        })}
                        {bottom > 0 ? (
                            <tr aria-hidden>
                                {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- a spacer for the rows below the window */}
                                <td colSpan={columnCount} style={{ height: bottom }} />
                            </tr>
                        ) : null}
                    </tbody>
                </table>
            )}
        </div>
    );
}
