import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { FilterPills, type FilterPill, type FilterProperty } from './filter-pills';

const jlpt: FilterPill = {
    property: 'jlpt',
    open: true,
    values: [
        { value: 'n5', label: 'N5', count: 12, checked: false },
        { value: 'n4', label: 'N4', count: 41, checked: false },
        { value: 'n3', label: 'N3', count: 128, checked: true }
    ]
};

function renderPills(
    open: boolean,
    handlers: {
        onValuesChange?: (property: FilterProperty, values: string[]) => void;
        onOpenChange?: (property: FilterProperty, open: boolean) => void;
        onRemove?: (property: FilterProperty) => void;
    }
) {
    return render(
        <FilterPills
            pills={[{ ...jlpt, open }]}
            addable={[]}
            onAdd={vi.fn<() => void>()}
            onOpenChange={handlers.onOpenChange ?? vi.fn<() => void>()}
            onValuesChange={handlers.onValuesChange ?? vi.fn<() => void>()}
            onRangeChange={vi.fn<() => void>()}
            onRemove={handlers.onRemove ?? vi.fn<() => void>()}
            onResetSort={vi.fn<() => void>()}
            onClear={vi.fn<() => void>()}
        />
    );
}

describe('FilterPills', () => {
    it('reports the new set of values and keeps the menu open', async () => {
        const onValuesChange = vi.fn<(property: FilterProperty, values: string[]) => void>();
        const onOpenChange = vi.fn<(property: FilterProperty, open: boolean) => void>();
        renderPills(true, { onValuesChange, onOpenChange });

        await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: /N4/ }));

        expect(onValuesChange).toHaveBeenCalledWith('jlpt', ['n4', 'n3']);
        expect(onOpenChange).not.toHaveBeenCalledWith('jlpt', false);
        expect(screen.getByRole('menu', { name: 'JLPT level' })).toBeVisible();
    });

    it('removes a pill', async () => {
        const onRemove = vi.fn<(property: FilterProperty) => void>();
        renderPills(false, { onRemove });

        await userEvent.click(screen.getByRole('button', { name: 'Remove the JLPT level filter' }));

        expect(onRemove).toHaveBeenCalledWith('jlpt');
    });
});
