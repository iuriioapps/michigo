import { render, screen } from '@testing-library/react';
import { createColumnHelper } from '@tanstack/react-table';
import { useState } from 'react';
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
const helper = createColumnHelper<typeof dataTableFeatures, Item>();
const columns = helper.columns([
    helper.accessor('name', { header: 'Name' }),
    helper.accessor('count', {
        header: 'Count',
        size: 100,
        enableSorting: true,
        sortDescFirst: true,
        meta: { numeric: true }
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
            getRow={index => ({ id: `i${index}`, name: `Item ${index}`, count: total - index })}
            getRowId={item => item.id}
            getRowName={item => item.name}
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
        screen.getByRole('table').parentElement!.scrollTop = 45 * 30_000;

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

    it('renders only a window of rows, and another window after a scroll', async () => {
        const onRangeChange = vi.fn<(start: number, end: number) => void>();
        render(<Items onRangeChange={onRangeChange} />);
        expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '50001');
        expect(rowIndexes()[0]).toBe(2);
        expect(rowIndexes().length).toBeLessThan(40);

        screen.getByRole('table').parentElement!.scrollTop = 45 * 20_000;

        await expect.poll(() => rowIndexes()[0]).toBeGreaterThan(19_000);
        expect(rowIndexes().length).toBeLessThan(40);
        // The range reports the rendered rows by their 0-based index, `end` exclusive.
        await expect
            .poll(() => onRangeChange.mock.lastCall)
            .toEqual([rowIndexes()[0]! - 2, rowIndexes().at(-1)! - 1]);
    });
});
