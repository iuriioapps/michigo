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
    play: async ({ userEvent }) => {
        await userEvent.tab();
    }
});

export const Disabled = meta.story({ args: { disabled: true } });

export const Group = meta.story({
    args: { defaultValue: 'pooled' },
    render: args => (
        <RadioGroup {...args}>
            {/* oxlint-disable-next-line jsx-a11y/label-has-associated-control -- the label wraps a Base UI control, which the rule cannot see */}
            <label className="inline-flex items-center gap-2 text-[13px]">
                <Radio value="pooled" />
                Pooled: all words of all Sources
            </label>
            {/* oxlint-disable-next-line jsx-a11y/label-has-associated-control -- the label wraps a Base UI control, which the rule cannot see */}
            <label className="inline-flex items-center gap-2 text-[13px]">
                <Radio value="average" />
                Average of the Sources
            </label>
        </RadioGroup>
    )
});
