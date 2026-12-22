import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { SwatchPicker } from './swatch-picker';

const options = [
    { value: 'theme', label: 'Theme', background: '#ffffff' },
    { value: 'sepia', label: 'Sepia', name: 'Sepia paper', background: '#f4ecd8', color: '#5b4636' }
];

describe('SwatchPicker', () => {
    it('is one Tab stop whose arrow keys pick the next swatch, the custom one included', async () => {
        const onValueChange = vi.fn<(value: unknown) => void>();
        render(
            <SwatchPicker
                aria-label="Colors"
                options={options}
                customLabel="Custom"
                defaultValue="theme"
                onValueChange={onValueChange}
            />
        );

        await userEvent.tab();

        expect(screen.getByRole('radio', { name: 'Theme' })).toHaveFocus();

        await userEvent.keyboard('{ArrowRight}');

        // The name, when given, says what the short label means.
        expect(screen.getByRole('radio', { name: 'Sepia paper' })).toBeChecked();
        expect(onValueChange).toHaveBeenLastCalledWith('sepia', expect.anything());

        await userEvent.keyboard('{ArrowRight}');

        expect(screen.getByRole('radio', { name: 'Custom' })).toBeChecked();
    });
});
