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
    play: async ({ userEvent }) => {
        await userEvent.tab();
    }
});

export const Disabled = meta.story({ args: { disabled: true } });

export const DisabledChecked = meta.story({ args: { disabled: true, defaultChecked: true } });

export const Labeled = meta.story({
    render: () => (
        // oxlint-disable-next-line jsx-a11y/label-has-associated-control -- the label wraps a Base UI control, which the rule cannot see
        <label className="inline-flex items-start gap-2 text-[13px]">
            <Checkbox className="mt-0.5" />
            Also delete 412 words that occur in no other Source
        </label>
    )
});
