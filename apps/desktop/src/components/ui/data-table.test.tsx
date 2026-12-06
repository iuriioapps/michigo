import { render, screen } from '@testing-library/react';
import { createColumnHelper } from '@tanstack/react-table';
import { createRef, useState } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import {
    DataTable,
    type dataTableFeatures,
    type DataTableProps,
    type DataTableSelection
} from './data-table';

interface Item {
    id: string;
    name: string;
    count: number;
}

const total = 50_000;
const loaded: Item[] = [];
const itemAt = (index: number) =>
    (loaded[index] ??= { id: `i${index}`, name: `Item ${index}`, count: total - index });
// Stable, as a caller's are, so only the props a test changes are new.
const idOf = (row: Item) => row.id;
const nameOf = (row: Item) => row.name;
const drawn = vi.fn<(name: string) => void>();
const helper = createColumnHelper<typeof dataTableFeatures, Item>();
const columns = helper.columns([
    helper.accessor('name', {
        header: 'Name',
        cell: ({ getValue }) => {
            drawn(getValue());
            return getValue();
        }
    }),
    helper.accessor('count', {
        header: 'Count',
        size: 100,
        enableSorting: true,
        sortDescFirst: true,
        meta: { numeric: true, hint: 'Times the item appears' }
    })
]);

function Items(props: Partial<DataTableProps<Item>>) {
    const [selection, setSelection] = useState<DataTableSelection>({ kind: 'ids', ids: new Set() });

    return (
        <DataTable
            label="Items"
            className="h-96"
            columns={columns}
            rowCount={total}
            getRow={itemAt}
            getRowId={idOf}
            getRowName={nameOf}
            selection={selection}
            onSelectionChange={setSelection}
            {...props}
        />
    );
}

const rowIndexes = () =>
    screen
        .getAllByRole('row')
        .map(row => Number(row.getAttribute('aria-rowindex')))
        .filter(index => index > 1);

describe('DataTable', () => {
    it('selects every matching row from the header, rows never loaded included', async () => {
        const onSelectionChange = vi.fn<(selection: DataTableSelection) => void>();
        render(
            <Items
                selection={{ kind: 'ids', ids: new Set() }}
                onSelectionChange={onSelectionChange}
            />
        );

        await userEvent.click(
            screen.getByRole('checkbox', { name: 'Select all, 0 of 50,000 selected' })
        );

        expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith({
            kind: 'all',
            except: new Set()
        });
    });

    it('keeps "all matching" on rows that scroll into view, and unpicks one into the exceptions', async () => {
        render(<Items />);
        await userEvent.click(screen.getByRole('checkbox', { name: /^Select all/ }));
        scrollBox().scrollTop = 45 * 30_000;

        const row = await screen.findByRole('checkbox', { name: 'Select Item 30010' });
        expect(row).toBeChecked();
        await userEvent.click(row);

        expect(screen.getByRole('checkbox', { name: /^Select all/ })).toHaveAccessibleName(
            'Select all, 49,999 of 50,000 selected'
        );
    });

    it('reports the column and the direction of a sort header', async () => {
        const onSortChange = vi.fn<(sort: { id: string; desc: boolean }) => void>();
        render(<Items onSortChange={onSortChange} />);

        await userEvent.click(screen.getByRole('button', { name: 'Count' }));

        expect(onSortChange).toHaveBeenCalledExactlyOnceWith({ id: 'count', desc: true });
    });

    it('describes a sort header by its hint and shows the hint on hover', async () => {
        render(<Items />);
        const header = screen.getByRole('button', { name: 'Count' });

        expect(header).toHaveAccessibleDescription('Times the item appears');
        await userEvent.hover(header);
        // The hidden description and the tooltip.
        await expect.poll(() => screen.getAllByText('Times the item appears')).toHaveLength(2);
    });

    it('renders only a window of rows, and another window after a scroll', async () => {
        const onRangeChange = vi.fn<(start: number, end: number) => void>();
        const box = createRef<HTMLDivElement>();
        render(<Items onRangeChange={onRangeChange} scrollRef={box} />);
        expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '50001');
        expect(rowIndexes()[0]).toBe(2);
        expect(rowIndexes().length).toBeLessThan(40);

        box.current!.scrollTop = 45 * 20_000;

        await expect.poll(() => rowIndexes()[0]).toBeGreaterThan(19_000);
        expect(rowIndexes().length).toBeLessThan(40);
        // The range reports the rendered rows by their 0-based index, `end` exclusive.
        await expect
            .poll(() => {
                const rows = rowIndexes();
                return [onRangeChange.mock.lastCall, [rows[0]! - 2, rows.at(-1)! - 1]];
            })
            .toSatisfy(([reported, rendered]) => String(reported) === String(rendered));
    });

    it('draws again only the rows that enter the window', async () => {
        render(<Items />);
        const before = new Set(rowIndexes());
        drawn.mockClear();

        scrollBox().scrollTop = 45 * 3;

        await expect.poll(() => rowIndexes().filter(index => !before.has(index))).toHaveLength(3);
        expect(drawn).toHaveBeenCalledTimes(3);
    });

    it('keeps a focused row control with its row when a row is inserted above', async () => {
        const rows = Array.from({ length: 20 }, (_, index) => itemAt(index));
        const { rerender } = render(<Items rowCount={20} getRow={index => rows[index]} />);
        await userEvent.click(screen.getByRole('checkbox', { name: 'Select Item 3' }));

        const shifted = [{ id: 'new', name: 'New item', count: 0 }, ...rows];
        rerender(<Items rowCount={21} getRow={index => shifted[index]} />);

        const checkbox = screen.getByRole('checkbox', { name: 'Select Item 3' });
        expect(checkbox).toHaveFocus();
        expect(checkbox).toBeChecked();
        expect(checkbox.closest('tr')).toHaveAttribute('aria-rowindex', '6');
    });

    it('shows a page that arrives behind the same getRow', async () => {
        const pages = new Map<number, Item>();
        const getRow = (index: number) => pages.get(index);
        const { rerender } = render(<Items getRow={getRow} />);
        expect(screen.queryByRole('checkbox', { name: 'Select Item 0' })).toBeNull();

        pages.set(0, itemAt(0));
        rerender(<Items getRow={getRow} />);

        await expect.element(screen.getByRole('checkbox', { name: 'Select Item 0' })).toBeVisible();
    });

    it('keeps every row where its size says, around a Gap words line that moves', async () => {
        const { rerender } = render(<Items gap={gap(4)} />);
        const head = screen.getAllByRole('row')[0]!.getBoundingClientRect().height;
        // The sizes the virtualizer adds up, so the rows never jump as the window moves.
        expect(scrollBox().scrollHeight).toBe(head + total * 45 + 26);
        expect(rowsOutOfPlace(head, 4)).toEqual([]);
        expect(screen.getByRole('row', { name: /Last Gap word: .* 95% target/ })).toHaveAttribute(
            'aria-rowindex',
            '5'
        );

        rerender(<Items gap={gap(30)} />);
        scrollBox().scrollTop = 45 * 25;

        await expect.poll(() => rowIndexes()[0]).toBeGreaterThan(2);
        expect(rowsOutOfPlace(head, 30)).toEqual([]);
    });
});

const gap = (after: number) => ({ after, label: 'Gap words end here', target: 95 });
const scrollBox = () => screen.getByRole('table').parentElement!;

/** Rows whose top is not the header, the rows above and the Gap words line if above. */
function rowsOutOfPlace(head: number, gapAfter: number) {
    const tableTop = screen.getByRole('table').getBoundingClientRect().top;

    return rowIndexes().flatMap(rowIndex => {
        const index = rowIndex - 2;
        const row = screen
            .getAllByRole('row')
            .find(tr => tr.getAttribute('aria-rowindex') === String(rowIndex))!;
        const top = row.getBoundingClientRect().top - tableTop;
        const expected = head + index * 45 + (index >= gapAfter ? 26 : 0);

        return Math.abs(top - expected) < 0.5 ? [] : [{ index, top, expected }];
    });
}
