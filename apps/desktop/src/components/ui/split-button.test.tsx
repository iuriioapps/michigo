import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import * as Menu from './menu';
import { SplitButton } from './split-button';

describe('SplitButton', () => {
    it('runs the action from one half and opens the options from the other', async () => {
        const onClick = vi.fn<() => void>();
        const onPick = vi.fn<() => void>();
        render(
            <SplitButton
                menuLabel="Note type"
                onClick={onClick}
                menu={
                    <Menu.Popup aria-label="Note type">
                        <Menu.Item onClick={onPick}>Reading note</Menu.Item>
                    </Menu.Popup>
                }
            >
                Send all
            </SplitButton>
        );

        await userEvent.click(screen.getByRole('button', { name: 'Send all' }));

        expect(onClick).toHaveBeenCalledOnce();
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Note type' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Reading note' }));

        expect(onPick).toHaveBeenCalledOnce();
        expect(onClick).toHaveBeenCalledOnce();
    });
});
