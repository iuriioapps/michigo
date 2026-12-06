import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { SegmentedControl } from './segmented-control';

const options = [
    { value: 'group', label: 'By group' },
    { value: 'easiest', label: 'Easiest first' }
] as const;

describe('SegmentedControl', () => {
    it('marks only the selected option as checked', () => {
        render(
            <SegmentedControl
                label="Sort"
                value="group"
                options={options}
                onChange={vi.fn<() => void>()}
            />
        );

        expect(screen.getByRole('radio', { name: 'By group' })).toBeChecked();
        expect(screen.getByRole('radio', { name: 'Easiest first' })).not.toBeChecked();
    });

    it('reports the chosen value', async () => {
        const user = userEvent.setup();
        const onChange = vi.fn<(value: 'group' | 'easiest') => void>();

        render(
            <SegmentedControl label="Sort" value="group" options={options} onChange={onChange} />
        );
        // The radio is visually hidden, so a person clicks its label.
        await user.click(screen.getByText('Easiest first'));

        expect(onChange).toHaveBeenCalledWith('easiest');
    });
});
