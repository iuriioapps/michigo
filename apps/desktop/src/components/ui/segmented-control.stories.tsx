import { expect, fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { SegmentedControl } from './segmented-control';

const meta = preview.meta({ component: SegmentedControl });

// Hover and focus are live.
export const WithCounts = meta.story({
    args: {
        'aria-label': 'Known',
        'defaultValue': 'unknown',
        'options': [
            { value: 'unknown', label: 'Unknown', count: '1,105' },
            { value: 'gap', label: 'Gap words', count: '214' },
            { value: 'known', label: 'Known', count: '3,707' },
            { value: 'all', label: 'All', count: '4,812' }
        ]
    }
});

export const NoCounts = meta.story({
    args: {
        'aria-label': 'Theme',
        'value': 'system',
        'onChange': fn(),
        'options': [
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' }
        ]
    },
    play: async ({ args, canvas, userEvent }) => {
        await userEvent.click(canvas.getAllByText('Dark')[0]!);
        await expect(args.onChange).toHaveBeenCalledWith('dark');
    }
});
