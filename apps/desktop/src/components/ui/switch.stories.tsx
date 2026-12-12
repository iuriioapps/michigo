import { expect } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Switch } from './switch';

const meta = preview.meta({ component: Switch, args: { 'aria-label': 'Known' } });

export const Off = meta.story();

export const On = meta.story({ args: { defaultChecked: true } });

export const Focused = meta.story({
    args: { defaultChecked: true },
    // One theme per story: a tab reaches only the first copy of the control.
    parameters: { themes: 'light' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.tab();
        await expect(canvas.getByRole('switch')).toHaveFocus();
    }
});

export const FocusedDark = meta.story({ ...Focused.input, parameters: { themes: 'dark' } });

export const Disabled = meta.story({ args: { disabled: true } });

export const DisabledOn = meta.story({ args: { disabled: true, defaultChecked: true } });

export const Labeled = meta.story({
    render: () => (
        <label className="inline-flex items-center gap-2 text-sm">
            <Switch defaultChecked />
            Known
        </label>
    )
});
