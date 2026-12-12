import { Check, Plus } from 'lucide-react';
import { expect, fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Chip } from './chip';

const meta = preview.meta({ component: Chip, args: { children: 'Expression note' } });

export const Tones = meta.story({
    render: () => (
        <div className="flex flex-wrap gap-3">
            <Chip>Expression note</Chip>
            <Chip tone="brand">Likely name</Chip>
            <Chip tone="ok">
                <Check aria-hidden />
                Sent
            </Chip>
            <Chip tone="warn">Already in Anki</Chip>
            <Chip tone="error">Failed</Chip>
            <Chip tone="dashed">
                <Plus aria-hidden />
                Add
            </Chip>
            <Chip tone="dashed">Unrecognized</Chip>
            <Chip tone="selected">i-adjective</Chip>
        </div>
    )
});

export const Removable = meta.story({
    args: {
        tone: 'selected',
        children: 'i-adjective',
        removeLabel: 'Remove i-adjective',
        onRemove: fn()
    },
    play: async ({ args, canvas, userEvent }) => {
        await userEvent.click(canvas.getAllByRole('button', { name: 'Remove i-adjective' })[0]!);
        await expect(args.onRemove).toHaveBeenCalledOnce();
    }
});
