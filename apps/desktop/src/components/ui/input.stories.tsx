import { Search } from 'lucide-react';

import preview from '../../../.storybook/preview';
import { Input } from './input';

const meta = preview.meta({
    component: Input,
    args: { 'aria-label': 'Name', 'placeholder': 'Name' }
});

export const Empty = meta.story();

export const Filled = meta.story({ args: { defaultValue: '葬送のフリーレン', lang: 'ja' } });

export const SearchField = meta.story({
    args: { 'aria-label': 'Search', 'placeholder': 'Search', 'icon': <Search />, 'hint': '⌘K' }
});

export const Disabled = meta.story({ args: { disabled: true, defaultValue: 'Season 1' } });
