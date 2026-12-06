import preview from '../../../.storybook/preview';
import { Input, Textarea } from './input';

const meta = preview.meta({
    component: Input,
    args: { 'aria-label': 'Name', 'placeholder': 'Name', 'className': 'w-45' }
});

export const Rest = meta.story();

export const Filled = meta.story({ args: { defaultValue: '葬送のフリーレン', lang: 'ja' } });

export const Focused = meta.story({
    args: { defaultValue: 'Season 1' },
    play: async ({ userEvent }) => {
        await userEvent.tab();
    }
});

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
        'className': 'w-[70px] text-right'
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
    play: async ({ userEvent }) => {
        await userEvent.tab();
    }
});
