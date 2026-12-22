import { fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { FilePicker } from './file-picker';

const meta = preview.meta({
    component: FilePicker,
    args: {
        label: 'Restore from a Backup',
        accept: '.zip',
        onPick: fn(),
        children: 'Restore from a Backup'
    }
});

export const Default = meta.story({});

export const Small = meta.story({ args: { size: 'sm' } });
