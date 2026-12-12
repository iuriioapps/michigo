import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import '../../i18n';
import { NumberStepper } from './number-stepper';

describe('NumberStepper', () => {
    it('disables minus at the minimum and plus at the maximum', async () => {
        render(<NumberStepper label="Snapshots to keep" min={1} max={2} defaultValue={1} />);

        expect(screen.getByRole('button', { name: 'Decrease' })).toBeDisabled();

        await userEvent.click(screen.getByRole('button', { name: 'Increase' }));

        expect(screen.getByRole('textbox', { name: 'Snapshots to keep' })).toHaveValue('2');
        expect(screen.getByRole('button', { name: 'Increase' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Decrease' })).toBeEnabled();
    });

    it('steps the value with the arrow keys', async () => {
        render(<NumberStepper label="Snapshots to keep" min={1} max={30} defaultValue={10} />);
        const value = screen.getByRole('textbox', { name: 'Snapshots to keep' });

        await userEvent.click(value);
        await userEvent.keyboard('{ArrowUp}');

        expect(value).toHaveValue('11');
    });
});
