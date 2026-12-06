import preview from '../../../.storybook/preview';
import { Switch } from './switch';

const meta = preview.meta({ component: Switch, args: { 'aria-label': 'Known' } });

export const Off = meta.story();

export const On = meta.story({ args: { defaultChecked: true } });

export const Focused = meta.story({
    args: { defaultChecked: true },
    play: async ({ userEvent }) => {
        await userEvent.tab();
    }
});

export const Disabled = meta.story({ args: { disabled: true } });

export const DisabledOn = meta.story({ args: { disabled: true, defaultChecked: true } });

export const Labeled = meta.story({
    render: () => (
        // oxlint-disable-next-line jsx-a11y/label-has-associated-control -- the label wraps a Base UI control, which the rule cannot see
        <label className="inline-flex items-center gap-2 text-[13px]">
            <Switch defaultChecked />
            Known
        </label>
    )
});
