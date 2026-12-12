import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import * as Menu from './menu';
import { SortableList, type SortableListProps } from './sortable-list';

const items = [
    { id: 'jmdict', label: 'JMdict', cells: ['JMdict (English)'] },
    { id: 'kanjidic', label: 'KANJIDIC2', cells: ['KANJIDIC2'] }
];

async function openMenu(name: string) {
    await userEvent.click(screen.getByRole('button', { name: `Reorder ${name}` }));

    return screen.findByRole('menu', { name: `Reorder ${name}` });
}

describe('SortableList', () => {
    it('moves a row down from its menu', async () => {
        const onMove = vi.fn<SortableListProps['onMove']>();
        render(<SortableList columns={['Dictionary']} items={items} onMove={onMove} />);

        await openMenu('JMdict');
        await userEvent.click(screen.getByRole('menuitem', { name: 'Move down' }));

        expect(onMove).toHaveBeenCalledExactlyOnceWith(0, 1);
        expect(screen.getByRole('status')).toHaveTextContent('JMdict moved to position 2 of 2');
    });

    it('opens the handle menu from the keyboard', async () => {
        render(
            <SortableList
                columns={['Dictionary']}
                items={items}
                onMove={vi.fn<SortableListProps['onMove']>()}
            />
        );

        await userEvent.tab();
        await userEvent.keyboard('{Enter}');

        expect(await screen.findByRole('menu', { name: 'Reorder JMdict' })).toBeInTheDocument();
    });

    it('gives a row that cannot move no handle and no Move items', async () => {
        render(
            <SortableList
                columns={['Dictionary']}
                items={[{ ...items[0]!, canMove: false }, items[1]!]}
                onMove={vi.fn<SortableListProps['onMove']>()}
                renderMenu={() => <Menu.Item>Remove</Menu.Item>}
            />
        );

        expect(screen.queryByRole('button', { name: 'Reorder JMdict' })).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'Menu for JMdict' }));
        await screen.findByRole('menuitem', { name: 'Remove' });
        expect(screen.queryByRole('menuitem', { name: 'Move down' })).toBeNull();
    });

    it('moves a row by dragging its handle below the next row', async () => {
        const onMove = vi.fn<SortableListProps['onMove']>();
        render(<SortableList columns={['Dictionary']} items={items} onMove={onMove} />);
        const target = screen.getByRole('row', { name: /KANJIDIC2/ });

        await userEvent.dragAndDrop(
            screen.getByRole('button', { name: 'Reorder JMdict' }),
            target,
            { targetPosition: { x: 8, y: target.getBoundingClientRect().height - 4 } }
        );

        expect(onMove).toHaveBeenCalledExactlyOnceWith(0, 1);
        expect(screen.getByRole('status')).toHaveTextContent('JMdict moved to position 2 of 2');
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
