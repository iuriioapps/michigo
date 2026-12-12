import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { SidePanel } from './side-panel';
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

// The search beside an open Word detail, as a word view draws them.
function View({ onPanelClose }: { onPanelClose: () => void }) {
    const [search, setSearch] = useState('魔法');
    const [searchOpen, setSearchOpen] = useState(true);
    const [panelOpen, setPanelOpen] = useState(true);

    return (
        <div className="relative flex">
            <WordViewBar
                scope="source"
                known="unknown"
                knownCounts={{ unknown: 188, gap: 41, known: 467, all: 655 }}
                search={search}
                searchOpen={searchOpen}
                pillCount={0}
                addable={['jlpt']}
                onKnownChange={vi.fn<() => void>()}
                onSearchChange={setSearch}
                onSearchOpenChange={setSearchOpen}
                onAddFilter={vi.fn<() => void>()}
            />
            <SidePanel
                open={panelOpen}
                aria-label="Word detail"
                onClose={() => {
                    onPanelClose();
                    setPanelOpen(false);
                }}
            >
                <p>Detail</p>
            </SidePanel>
        </div>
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

    it('closes only the search on Escape, not an open Side panel', async () => {
        const onPanelClose = vi.fn<() => void>();
        render(<View onPanelClose={onPanelClose} />);

        await userEvent.click(screen.getByRole('textbox', { name: 'Search this table' }));
        await userEvent.keyboard('{Escape}');

        // The panel stays in the DOM while it fades out, so ask whether it was told to close.
        expect(screen.queryByRole('textbox')).toBeNull();
        expect(onPanelClose).not.toHaveBeenCalled();
    });
});
