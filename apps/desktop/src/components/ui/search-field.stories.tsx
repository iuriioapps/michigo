import preview from '../../../.storybook/preview';
import { SearchField } from './search-field';

const meta = preview.meta({
    component: SearchField,
    args: { 'aria-label': 'Search', 'placeholder': 'Search', 'className': 'w-54' }
});

export const WithHint = meta.story({ args: { hint: '⌘K' } });

export const FocusedWithText = meta.story({
    args: { defaultValue: 'まほう', lang: 'ja' },
    play: async ({ userEvent }) => {
        await userEvent.tab();
    }
});
