import { fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { NameDialog } from './name-dialog';

const meta = preview.meta({
    component: NameDialog,
    args: {
        open: true,
        onClose: fn(),
        onSubmit: fn(),
        title: 'New group',
        submitLabel: 'Create group'
    }
});

export const Empty = meta.story({ parameters: { themes: 'light' } });

export const Rename = meta.story({
    parameters: { themes: 'dark' },
    args: { title: 'Rename group', initialName: 'Season 1', submitLabel: 'Rename' }
});
