import { expect } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Input, Textarea } from './input';

const meta = preview.meta({
    component: Input,
    args: { 'aria-label': 'Name', 'placeholder': 'Name', 'className': 'w-45' }
});

export const Rest = meta.story();

export const Filled = meta.story({ args: { defaultValue: '星降る森の旅人', lang: 'ja' } });

export const Focused = meta.story({
    args: { defaultValue: 'Season 1' },
    // One theme per story: a tab reaches only the first copy of the control.
    parameters: { themes: 'light' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.tab();
        await expect(canvas.getByRole('textbox')).toHaveFocus();
    }
});

export const FocusedDark = meta.story({ ...Focused.input, parameters: { themes: 'dark' } });

export const Invalid = meta.story({
    args: { 'aria-label': 'Coverage target', 'aria-invalid': true, 'defaultValue': '120%' }
});

export const Disabled = meta.story({ args: { disabled: true, defaultValue: 'Season 1' } });

export const Small = meta.story({
    args: {
        'size': 'sm',
        'aria-label': 'Highest rank',
        'defaultValue': '5,000',
        'className': 'w-30'
    }
});

export const SmallNumeric = meta.story({
    args: {
        'size': 'sm',
        'aria-label': 'Coverage target',
        'defaultValue': '95%',
        'className': 'w-17.5 text-right'
    }
});

export const Code = meta.story({
    args: {
        'tone': 'code',
        'aria-label': 'Manifest URL',
        'defaultValue': 'https://example.org/michigo/manifest.json',
        'className': 'w-95'
    }
});

export const TextArea = meta.story({
    render: () => (
        <Textarea
            aria-label="My note"
            rows={2}
            lang="ja"
            className="w-70"
            defaultValue="Also read つらい: painful."
        />
    )
});

export const TextAreaFocused = meta.story({
    render: () => <Textarea aria-label="My note" rows={2} className="w-50" defaultValue="spicy" />,
    // One theme per story: a tab reaches only the first copy of the control.
    parameters: { themes: 'light' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.tab();
        await expect(canvas.getByRole('textbox')).toHaveFocus();
    }
});

export const TextAreaFocusedDark = meta.story({
    ...TextAreaFocused.input,
    parameters: { themes: 'dark' }
});

export const TextAreaInvalid = meta.story({
    render: () => (
        <Textarea
            aria-label="My note"
            aria-invalid
            rows={2}
            className="w-50"
            defaultValue="spicy"
        />
    )
});

export const TextAreaDisabled = meta.story({
    render: () => (
        <Textarea aria-label="My note" disabled rows={2} className="w-50" defaultValue="spicy" />
    )
});
