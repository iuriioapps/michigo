import preview from '../../../.storybook/preview';
import { Button } from './button';
import { EmptyState } from './empty-state';

const meta = preview.meta({ component: EmptyState });

export const View = meta.story({
    args: {
        heading: 'No words match these filters',
        description: 'Remove a pill or clear them all.',
        action: <Button size="sm">Clear filters</Button>
    }
});

export const Compact = meta.story({
    args: {
        size: 'compact',
        heading: 'No Snapshots yet',
        description: 'The first one is taken today.',
        className: 'max-w-60'
    }
});

export const Drop = meta.story({
    args: {
        variant: 'drop',
        description: 'Drop files, folders or a zip',
        action: <Button size="sm">Choose files</Button>,
        className: 'max-w-60'
    }
});

export const DropFilesOver = meta.story({
    args: {
        'variant': 'drop',
        'heading': 'Drop to import 12 files',
        'data-over': true,
        'className': 'max-w-60'
    }
});
