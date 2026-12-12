import { expect } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { SearchField } from './search-field';

const meta = preview.meta({
    component: SearchField,
    args: { 'aria-label': 'Search', 'placeholder': 'Search', 'className': 'w-54' }
});

export const WithHint = meta.story({ args: { hint: '⌘K' } });

export const FocusedWithText = meta.story({
    args: { defaultValue: 'まほう', lang: 'ja' },
    // One theme per story: a tab reaches only the first copy of the control.
    parameters: { themes: 'light' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.tab();
        await expect(canvas.getByRole('textbox', { name: 'Search' })).toHaveFocus();
    }
});

export const FocusedWithTextDark = meta.story({
    ...FocusedWithText.input,
    parameters: { themes: 'dark' }
});
