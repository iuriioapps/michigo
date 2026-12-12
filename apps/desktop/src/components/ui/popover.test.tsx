import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { Button } from './button';
import * as Popover from './popover';

describe('Popover', () => {
    it('closes on Escape and returns focus to its trigger', async () => {
        render(
            <Popover.Root>
                <Popover.Trigger render={<Button />}>Frequency rank</Popover.Trigger>
                <Popover.Popup aria-label="Frequency rank">
                    <Button>Apply</Button>
                </Popover.Popup>
            </Popover.Root>
        );
        const trigger = screen.getByRole('button', { name: 'Frequency rank' });

        await userEvent.click(trigger);
        expect(await screen.findByRole('dialog', { name: 'Frequency rank' })).toBeInTheDocument();

        await userEvent.keyboard('{Escape}');

        await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
        expect(trigger).toHaveFocus();
    });
});
