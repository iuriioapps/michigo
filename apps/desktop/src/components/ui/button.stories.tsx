import { Plus } from 'lucide-react';
import { expect, fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Button } from './button';

const meta = preview.meta({
    component: Button,
    args: { children: 'New Project', onClick: fn() }
});

export const Primary = meta.story();

export const Outline = meta.story({ args: { variant: 'outline', children: 'Cancel' } });

export const Ghost = meta.story({ args: { variant: 'ghost', children: 'Clear filters' } });

export const Small = meta.story({ args: { size: 'sm', children: 'Mark Known' } });

export const Disabled = meta.story({ args: { disabled: true } });

export const Icon = meta.story({
    args: { 'size': 'icon', 'aria-label': 'New Project', 'children': <Plus aria-hidden /> }
});

export const Clicked = meta.story({
    parameters: { themes: 'light' },
    play: async ({ args, canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'New Project' }));
        await expect(args.onClick).toHaveBeenCalledOnce();
    }
});
