import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { WordViewBar, type KnownValue } from './word-view-bar';

function renderBar(props: {
    onKnownChange?: (value: KnownValue) => void;
    onSearchOpenChange?: (open: boolean) => void;
}) {
    return render(
        <WordViewBar
            scope="source"
            known="unknown"
            knownCounts={{ unknown: 188, gap: 41, known: 467, all: 655 }}
            search=""
            searchOpen={false}
            pillCount={0}
            addable={['jlpt']}
            onKnownChange={props.onKnownChange ?? vi.fn<() => void>()}
            onSearchChange={vi.fn<() => void>()}
            onSearchOpenChange={props.onSearchOpenChange ?? vi.fn<() => void>()}
            onAddFilter={vi.fn<() => void>()}
        />
    );
}

describe('WordViewBar', () => {
    it('reports the Known value a person picks', async () => {
        const onKnownChange = vi.fn<(value: KnownValue) => void>();
        renderBar({ onKnownChange });

        // The radio is visually hidden, so a person clicks its label.
        await userEvent.click(screen.getByText('Gap words'));

        expect(onKnownChange).toHaveBeenCalledWith('gap');
    });

    it('opens the search field from its button', async () => {
        const onSearchOpenChange = vi.fn<(open: boolean) => void>();
        renderBar({ onSearchOpenChange });

        await userEvent.click(screen.getByRole('button', { name: 'Search this table' }));

        expect(onSearchOpenChange).toHaveBeenCalledWith(true);
    });
});
