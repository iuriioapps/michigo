import preview from '../../../.storybook/preview';
import { Field } from './field';
import { Select } from './select';

const decks = [
    { value: 'mining', label: 'Japanese::Mining' },
    { value: 'core', label: 'Core 2k' },
    { value: 'all', label: 'All decks' }
];

const meta = preview.meta({
    component: Select,
    args: { 'items': decks, 'aria-label': 'Deck' }
});

export const Placeholder = meta.story({ args: { placeholder: 'Choose a deck' } });

export const Value = meta.story({ args: { defaultValue: 'mining' } });

export const Focused = meta.story({
    args: {
        'aria-label': 'System voice',
        'items': [{ value: 'kyoko', label: 'Kyoko (ja-JP)' }],
        'defaultValue': 'kyoko'
    },
    play: async ({ userEvent }) => {
        await userEvent.tab();
    }
});

export const Disabled = meta.story({
    args: {
        'aria-label': 'Backup schedule',
        'items': [{ value: 'daily', label: 'Daily' }],
        'defaultValue': 'daily',
        'disabled': true
    }
});

export const Small = meta.story({
    args: {
        'size': 'sm',
        'aria-label': 'Field',
        'items': [{ value: 'reading', label: 'Reading' }],
        'defaultValue': 'reading'
    }
});

const noteTypes = [
    { value: 'expression', label: 'Expression note' },
    { value: 'reading', label: 'Reading note' },
    { value: 'basic', label: 'Basic' },
    { value: 'cloze', label: 'Cloze', disabled: true }
];

// The list portals out of the side-by-side panels, so the open story has a light and a dark twin.
const open = {
    'items': noteTypes,
    'aria-label': 'Note type',
    'defaultValue': 'expression',
    'defaultOpen': true,
    'className': 'w-55'
};

export const Open = meta.story({ parameters: { themes: 'light' }, args: open });

export const OpenDark = meta.story({ parameters: { themes: 'dark' }, args: open });

export const InField = meta.story({
    render: () => (
        <Field label="Deck" description="New cards go to this deck." className="w-60">
            <Select items={decks} aria-label="Deck" placeholder="Choose a deck" />
        </Field>
    )
});
