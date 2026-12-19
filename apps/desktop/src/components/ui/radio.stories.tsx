import { expect } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Radio, RadioGroup } from './radio';

const meta = preview.meta({
    component: RadioGroup,
    args: { 'aria-label': 'How Project Coverage is counted' },
    render: args => (
        <RadioGroup {...args}>
            <Radio value="pooled" aria-label="Pooled" />
        </RadioGroup>
    )
});

export const Unchecked = meta.story();

export const Checked = meta.story({ args: { defaultValue: 'pooled' } });

export const Focused = meta.story({
    args: { defaultValue: 'pooled' },
    // One theme per story: a tab reaches only the first copy of the control.
    parameters: { themes: 'light' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.tab();
        await expect(canvas.getByRole('radio')).toHaveFocus();
    }
});

export const FocusedDark = meta.story({ ...Focused.input, parameters: { themes: 'dark' } });

export const Disabled = meta.story({ args: { disabled: true } });

export const Group = meta.story({
    args: { defaultValue: 'pooled' },
    render: args => (
        <RadioGroup {...args}>
            <label className="inline-flex items-center gap-2 text-sm">
                <Radio value="pooled" />
                Pooled: all words of all Sources
            </label>
            <label className="inline-flex items-center gap-2 text-sm">
                <Radio value="average" />
                Average of the Sources
            </label>
        </RadioGroup>
    )
});
