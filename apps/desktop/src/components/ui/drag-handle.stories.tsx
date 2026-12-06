import preview from '../../../.storybook/preview';
import { DragHandle, DragPreview } from './drag-handle';

const meta = preview.meta({
    component: DragHandle,
    args: { 'aria-label': 'Drag JMdict to reorder' }
});

// Idle and dragging; hover and focus are live.
export const States = meta.story({
    render: args => (
        <div className="flex items-center gap-4">
            <DragHandle {...args} />
            <DragHandle {...args} data-dragging="" />
        </div>
    )
});

export const Preview = meta.story({
    render: () => <DragPreview>JapanesePod101</DragPreview>
});
