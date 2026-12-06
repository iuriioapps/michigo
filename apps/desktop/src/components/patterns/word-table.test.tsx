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
        wordLists: [],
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

    it('keeps only Word, Reading, Occurrences and Known while the side panel is open', () => {
        renderTable({ columnSet: 'panel' });

        expect(screen.getAllByRole('columnheader').map(header => header.textContent)).toStrictEqual(
            ['Word', 'Reading', 'Occurrences', 'Known']
        );
    });
});
