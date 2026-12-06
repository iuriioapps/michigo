import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import * as Menu from '@/components/ui/menu';

import { SelectionBar } from './selection-bar';

const wordListMenu = (
    <Menu.Popup aria-label="Word Lists">
        <Menu.Item>Magic terms</Menu.Item>
    </Menu.Popup>
);

describe('SelectionBar', () => {
    it('calls the action a person picks, and says why another is disabled', async () => {
        const onMarkKnown = vi.fn<() => void>();
        const onAddToCardQueue = vi.fn<() => void>();
        render(
            <SelectionBar
                count={3}
                onMarkKnown={onMarkKnown}
                onAddToCardQueue={onAddToCardQueue}
                disabledReasons={{ addToCardQueue: 'Anki is off.' }}
            />
        );

        await userEvent.click(screen.getByRole('button', { name: 'Mark Known' }));
        const cardQueue = screen.getByRole('button', { name: 'Add to Card Queue' });
        // Playwright refuses to click an aria-disabled element unless forced; a person can.
        await userEvent.click(cardQueue, { force: true });

        expect(onMarkKnown).toHaveBeenCalledOnce();
        expect(onAddToCardQueue).not.toHaveBeenCalled();
        expect(cardQueue).toHaveAccessibleDescription('Anki is off.');
        expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    });

    it('opens the Word List menu the feature passes in', async () => {
        render(<SelectionBar count={3} wordListMenu={wordListMenu} />);

        await userEvent.click(screen.getByRole('button', { name: 'Add to Word List' }));

        const item = await screen.findByRole('menuitem', { name: 'Magic terms' });
        await vi.waitFor(() => expect(item).toBeVisible());
    });

    it('ignores every action while one is pending, and keeps focus on it', async () => {
        const onMarkKnown = vi.fn<() => void>();
        const { rerender } = render(
            <SelectionBar count={3} onMarkKnown={onMarkKnown} wordListMenu={wordListMenu} />
        );
        const markKnown = screen.getByRole('button', { name: 'Mark Known' });
        await userEvent.click(markKnown);
        rerender(
            <SelectionBar count={3} onMarkKnown={onMarkKnown} wordListMenu={wordListMenu} pending />
        );

        await userEvent.click(markKnown, { force: true });
        expect(markKnown).toHaveFocus();
        await userEvent.click(screen.getByRole('button', { name: 'Add to Word List' }), {
            force: true
        });

        expect(onMarkKnown).toHaveBeenCalledOnce();
        expect(markKnown).toHaveAttribute('aria-disabled', 'true');
        expect(screen.queryByRole('menu')).toBeNull();
    });
});
