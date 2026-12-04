import type { Meta, StoryObj } from '@storybook/react-vite';
import { Search } from 'lucide-react';

import { Input } from './input';

const meta = {
    component: Input,
    args: { 'aria-label': 'Name', 'placeholder': 'Name' }
} satisfies Meta<typeof Input>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Filled: Story = { args: { defaultValue: '葬送のフリーレン', lang: 'ja' } };

export const SearchField: Story = {
    args: { 'aria-label': 'Search', 'placeholder': 'Search', 'icon': <Search />, 'hint': '⌘K' }
};

export const Disabled: Story = { args: { disabled: true, defaultValue: 'Season 1' } };
