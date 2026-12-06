import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { WordTable, type WordTableProps, type WordTableRow } from './word-table';

const rows: WordTableRow[] = [
    {
        id: 'w1',
        spelling: '魔法',
        reading: 'まほう',
        meaning: 'magic',
        kind: 'word',
        occurrences: 512,
        sources: 28,
        jlpt: 3,
        frequencyRank: 1204,
        wordLists: ['魔法の言葉', 'Fantasy'],
        known: false,
        canPlay: true
    },
    {
        id: 'w2',
        spelling: 'ゼーリエ',
        kind: 'unrecognized',
        occurrences: 39,
        sources: 9,
        wordLists: [],
        known: false,
        canPlay: false
    }
];

function renderTable(props: Partial<WordTableProps> = {}) {
    const callbacks = {
        onOpenWord: vi.fn<(id: string) => void>(),
        onPlay: vi.fn<(id: string) => void>(),
        onKnownChange: vi.fn<(id: string, known: boolean) => void>()
    };
    render(
        <WordTable
            view="project"
            className="h-96"
            rowCount={rows.length}
            getRow={index => rows[index]}
            {...callbacks}
            {...props}
        />
    );

    return callbacks;
}

describe('WordTable', () => {
    it('reports the word id and the new value when Known is toggled', async () => {
        const { onKnownChange } = renderTable();

        await userEvent.click(screen.getByRole('switch', { name: 'Known: 魔法' }));

        expect(onKnownChange).toHaveBeenCalledExactlyOnceWith('w1', true);
    });

    it('opens and plays the word that is clicked, and says why an Unrecognized one cannot play', async () => {
        const { onOpenWord, onPlay } = renderTable();

        await userEvent.click(screen.getByRole('button', { name: '魔法' }));
        await userEvent.click(screen.getByRole('button', { name: 'Play 魔法' }));

        expect(onOpenWord).toHaveBeenCalledExactlyOnceWith('w1');
        expect(onPlay).toHaveBeenCalledExactlyOnceWith('w1');
        const unrecognized = screen.getByRole('button', { name: 'Play ゼーリエ' });
        expect(unrecognized).toHaveAttribute('aria-disabled', 'true');
        expect(unrecognized).toHaveAccessibleDescription('No audio for Unrecognized text');
    });

    it('sorts by Word, and by Freq. rank lowest first, on the first click', async () => {
        const onSortChange = vi.fn<(sort: { id: string; desc: boolean }) => void>();
        renderTable({ view: 'wordBank', onSortChange });

        await userEvent.click(screen.getByRole('button', { name: 'Word' }));
        await userEvent.click(screen.getByRole('button', { name: 'Freq. rank' }));

        expect(onSortChange.mock.calls).toStrictEqual([
            [{ id: 'word', desc: false }],
            [{ id: 'frequencyRank', desc: false }]
        ]);
    });

    it('describes a disabled Play button by why it cannot play, in the shared tooltip too', async () => {
        const reason = 'No audio is available. Every Audio Source is off.';
        renderTable({
            getRow: index => (rows[index] ? { ...rows[index], canPlay: false } : undefined)
        });
        const play = screen.getByRole('button', { name: 'Play 魔法' });

        expect(play).toHaveAccessibleDescription(reason);
        await userEvent.hover(play);
        // The hidden description and the tooltip.
        await expect.poll(() => screen.getAllByText(reason)).toHaveLength(2);
    });

    it('gives each Word List name its own language', () => {
        renderTable({ view: 'wordBank' });

        expect(screen.getByText('魔法の言葉')).toHaveAttribute('lang', 'ja');
        expect(screen.getByText('Fantasy')).not.toHaveAttribute('lang');
    });

    it('keeps only Word, Reading, Occurrences and Known while the side panel is open', () => {
        renderTable({ columnSet: 'panel' });

        expect(screen.getAllByRole('columnheader').map(header => header.textContent)).toStrictEqual(
            ['Word', 'Reading', 'Occurrences', 'Known']
        );
    });
});
