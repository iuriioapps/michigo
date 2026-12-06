import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { SortableList, type SortableListProps } from './sortable-list';

const items = [
    { id: 'jmdict', label: 'JMdict', cells: ['JMdict (English)'] },
    { id: 'kanjidic', label: 'KANJIDIC2', cells: ['KANJIDIC2'] }
];

async function openMenu(name: string) {
    await userEvent.click(screen.getByRole('button', { name: `Menu for ${name}` }));

    return screen.findByRole('menu', { name: `Menu for ${name}` });
}

describe('SortableList', () => {
    it('moves a row down from its menu', async () => {
        const onMove = vi.fn<SortableListProps['onMove']>();
        render(<SortableList columns={['Dictionary']} items={items} onMove={onMove} />);

        await openMenu('JMdict');
        await userEvent.click(screen.getByRole('menuitem', { name: 'Move down' }));

        expect(onMove).toHaveBeenCalledExactlyOnceWith(0, 1);
    });

    it('moves a row by dragging its handle below the next row', async () => {
        const onMove = vi.fn<SortableListProps['onMove']>();
        render(<SortableList columns={['Dictionary']} items={items} onMove={onMove} />);
        const target = screen.getByRole('row', { name: /KANJIDIC2/ });

        await userEvent.dragAndDrop(
            screen.getByRole('button', { name: 'Drag JMdict to reorder' }),
            target,
            { targetPosition: { x: 8, y: target.getBoundingClientRect().height - 4 } }
        );

        expect(onMove).toHaveBeenCalledExactlyOnceWith(0, 1);
    });

    it('disables Move up on the first row and Move down on the last', async () => {
        render(
            <SortableList
                columns={['Dictionary']}
                items={items}
                onMove={vi.fn<SortableListProps['onMove']>()}
            />
        );

        await openMenu('JMdict');
        expect(screen.getByRole('menuitem', { name: 'Move up' })).toHaveAttribute(
            'aria-disabled',
            'true'
        );
        expect(screen.getByRole('menuitem', { name: 'Move down' })).not.toHaveAttribute(
            'aria-disabled'
        );
        await userEvent.keyboard('{Escape}');

        await openMenu('KANJIDIC2');
        expect(screen.getByRole('menuitem', { name: 'Move down' })).toHaveAttribute(
            'aria-disabled',
            'true'
        );
    });
});
