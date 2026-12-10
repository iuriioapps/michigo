import { expect } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Checkbox } from './checkbox';

const meta = preview.meta({ component: Checkbox, args: { 'aria-label': 'Select word' } });

export const Unchecked = meta.story();

export const Checked = meta.story({ args: { defaultChecked: true } });

export const Indeterminate = meta.story({
    args: { 'aria-label': 'Select all, some selected', 'indeterminate': true }
});

export const Focused = meta.story({
    args: { defaultChecked: true },
    // One theme per story: a tab reaches only the first copy of the control.
    parameters: { themes: 'light' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.tab();
        await expect(canvas.getByRole('checkbox')).toHaveFocus();
    }
});

export const FocusedDark = meta.story({ ...Focused.input, parameters: { themes: 'dark' } });

export const Disabled = meta.story({ args: { disabled: true } });

export const DisabledChecked = meta.story({ args: { disabled: true, defaultChecked: true } });

export const Labeled = meta.story({
    render: () => (
        <label className="inline-flex items-start gap-2 text-sm">
            <Checkbox className="mt-0.5" />
            Also delete 412 words that occur in no other Source
        </label>
    )
});
