import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { useShortcut } from './use-shortcut';

function Search({ onFocusSearch }: { onFocusSearch: () => void }) {
    useShortcut({ 'Mod+k': onFocusSearch });

    return <input aria-label="Search" />;
}

describe('useShortcut', () => {
    it('runs a shortcut, but not while a text field has the focus', async () => {
        const onFocusSearch = vi.fn<(...args: unknown[]) => void>();

        render(<Search onFocusSearch={onFocusSearch} />);

        await userEvent.keyboard('{Meta>}k{/Meta}');
        expect(onFocusSearch).toHaveBeenCalledOnce();

        await userEvent.click(screen.getByRole('textbox', { name: 'Search' }));
        await userEvent.keyboard('{Meta>}k{/Meta}');
        expect(onFocusSearch).toHaveBeenCalledOnce();
    });
});
