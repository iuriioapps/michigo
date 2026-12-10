import { expect } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { SwatchPicker } from './swatch-picker';

const meta = preview.meta({
    component: SwatchPicker,
    args: {
        'aria-label': 'Colors',
        'defaultValue': 'theme',
        'customLabel': 'Custom',
        'options': [
            {
                value: 'theme',
                label: 'Theme',
                background: 'linear-gradient(135deg, #ffffff 50%, #1c1b22 50%)'
            },
            { value: 'sepia', label: 'Sepia', background: '#f4ecd8', color: '#5b4636' },
            { value: 'cream', label: 'Cream', background: '#f6f3e9', color: '#39322b' },
            { value: 'dark', label: 'Dark', background: '#202124', color: '#e3e3e3' },
            { value: 'contrast', label: 'Contrast', background: '#000000', color: '#ffffff' }
        ]
    }
});

export const ThemeSelected = meta.story();

export const CustomSelected = meta.story({ args: { defaultValue: 'custom' } });

/** The focus ring sits outside the ring that marks the selected swatch. */
export const FocusedSelected = meta.story({
    parameters: { themes: 'light' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.tab();
        await expect(canvas.getByRole('radio', { name: 'Theme' })).toHaveFocus();
    }
});

export const FocusedSelectedDark = meta.story({
    ...FocusedSelected.input,
    parameters: { themes: 'dark' }
});
