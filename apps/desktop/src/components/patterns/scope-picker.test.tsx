import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { ScopePicker } from './scope-picker';

const tree = {
    id: 'project',
    count: 40,
    groups: [
        {
            id: 'season-1',
            name: 'Season 1',
            sources: [{ id: 'chapter-1', title: '第1話', count: 12 }]
        }
    ],
    ungrouped: [{ id: 'special', title: '特別編', count: 3 }]
};

describe('ScopePicker', () => {
    it('reports the Source picked from the tree, with the counts in the caller words', async () => {
        const onScopeChange = vi.fn<(id: string) => void>();

        render(
            <ScopePicker
                scope={{ tree, value: 'project' }}
                onScopeChange={onScopeChange}
                formatCount={count => `${String(count)} Patterns`}
            />
        );
        await userEvent.click(screen.getByRole('button', { name: /Scope/ }));
        await userEvent.click(await screen.findByRole('menuitemradio', { name: /特別編/ }));

        expect(onScopeChange).toHaveBeenCalledWith('special');
    });

    it('shows the counts the caller formats', async () => {
        render(
            <ScopePicker
                scope={{ tree, value: 'project' }}
                formatCount={count => `${String(count)} Patterns`}
            />
        );
        await userEvent.click(screen.getByRole('button', { name: /Scope/ }));

        expect(
            await screen.findByRole('menuitemradio', { name: /第1話.*12 Patterns/ })
        ).toBeInTheDocument();
    });
});
