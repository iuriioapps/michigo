import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { Button } from './button';
import * as Menu from './menu';

describe('Menu', () => {
    it('stays open while a checkbox item toggles', async () => {
        render(
            <Menu.Root>
                <Menu.Trigger render={<Button />}>JLPT level</Menu.Trigger>
                <Menu.Popup aria-label="JLPT level">
                    <Menu.CheckboxItem>N3</Menu.CheckboxItem>
                    <Menu.CheckboxItem>N2</Menu.CheckboxItem>
                </Menu.Popup>
            </Menu.Root>
        );

        await userEvent.click(screen.getByRole('button', { name: 'JLPT level' }));
        await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'N3' }));
        await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'N2' }));

        expect(screen.getByRole('menu', { name: 'JLPT level' })).toBeVisible();
        expect(screen.getByRole('menuitemcheckbox', { name: 'N3' })).toBeChecked();
        expect(screen.getByRole('menuitemcheckbox', { name: 'N2' })).toBeChecked();

        await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'N3' }));

        expect(screen.getByRole('menuitemcheckbox', { name: 'N3' })).not.toBeChecked();
    });
});
