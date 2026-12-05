import type { Meta, StoryObj } from '@storybook/react-vite';

import { Badge } from './badge';

const meta = {
    component: Badge,
    args: { children: '12' }
} satisfies Meta<typeof Badge>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Accent: Story = { args: { variant: 'accent' } };

export const Muted: Story = { args: { variant: 'muted' } };

export const Outline: Story = { args: { variant: 'outline', children: '99+' } };
