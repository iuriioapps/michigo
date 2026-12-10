import preview from '../../../.storybook/preview';
import { Field } from './field';
import { Input, Textarea } from './input';

const meta = preview.meta({
    component: Field,
    args: { label: 'Name', className: 'w-50', children: <Input defaultValue="Season 1" /> }
});

export const Label = meta.story();

export const LabelDescription = meta.story({
    args: {
        label: 'Address',
        description: 'AnkiConnect listens here.',
        className: 'w-55',
        children: <Input tone="code" defaultValue="http://127.0.0.1:8765" />
    }
});

export const LabelError = meta.story({
    args: {
        label: 'Coverage target',
        error: 'Enter 50% to 100%.',
        children: <Input defaultValue="120%" />
    }
});

export const WithTextarea = meta.story({
    args: {
        label: 'My note',
        className: 'w-70',
        children: <Textarea rows={2} defaultValue="spicy" />
    }
});

/** The error replaces nothing: it shows under the description. */
export const LabelDescriptionError = meta.story({
    args: {
        label: 'Coverage target',
        description: 'Empty uses the global target.',
        error: 'Enter 50% to 100%.',
        children: <Input defaultValue="120%" />
    }
});
