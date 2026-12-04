import type { Meta, StoryObj } from '@storybook/react-vite';
import { Plus } from 'lucide-react';
import { expect, fn, userEvent, within } from 'storybook/test';

import { Button } from './button';

const meta = {
    component: Button,
    args: { children: 'New Project', onClick: fn() }
} satisfies Meta<typeof Button>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Primary: Story = {};

export const Outline: Story = { args: { variant: 'outline', children: 'Cancel' } };

export const Ghost: Story = { args: { variant: 'ghost', children: 'Clear filters' } };

export const Small: Story = { args: { size: 'sm', children: 'Mark Known' } };

export const Disabled: Story = { args: { disabled: true } };

export const Icon: Story = {
    args: { 'size': 'icon', 'aria-label': 'New Project', 'children': <Plus aria-hidden /> }
};

export const Clicked: Story = {
    parameters: { themes: 'light' },
    play: async ({ args, canvasElement }) => {
        await userEvent.click(within(canvasElement).getByRole('button', { name: 'New Project' }));
        await expect(args.onClick).toHaveBeenCalledOnce();
    }
};
