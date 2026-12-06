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
                aria-label="Sort"
                value="group"
                options={options}
                onChange={vi.fn<() => void>()}
            />
        );

        expect(screen.getByRole('radiogroup', { name: 'Sort' })).toBeInTheDocument();
        expect(screen.getByRole('radio', { name: 'By group' })).toBeChecked();
        expect(screen.getByRole('radio', { name: 'Easiest first' })).not.toBeChecked();
    });

    it('reports the chosen value', async () => {
        const onChange = vi.fn<(value: 'group' | 'easiest') => void>();

        render(
            <SegmentedControl
                aria-label="Sort"
                value="group"
                options={options}
                onChange={onChange}
            />
        );
        // The radio is visually hidden, so a person clicks its label.
        await userEvent.click(screen.getByText('Easiest first'));

        expect(onChange).toHaveBeenCalledWith('easiest');
    });

    it('selects with the arrow keys when uncontrolled', async () => {
        render(<SegmentedControl aria-label="Sort" defaultValue="group" options={options} />);

        await userEvent.tab();
        expect(screen.getByRole('radio', { name: 'By group' })).toHaveFocus();
        await userEvent.keyboard('{ArrowRight}');

        expect(screen.getByRole('radio', { name: 'Easiest first' })).toBeChecked();
    });

    it('names an option with its count', () => {
        render(
            <SegmentedControl
                aria-label="Known"
                defaultValue="unknown"
                options={[{ value: 'unknown', label: 'Unknown', count: '1,105' }]}
            />
        );

        expect(screen.getByRole('radio', { name: 'Unknown 1,105' })).toBeChecked();
    });
});
