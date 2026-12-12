import { describe, expect, it } from 'vitest';

import type { FakeWordRow } from '@/fake/words';

import { byKnown, gapWords, matching, selectedCount, selectedIds, sorted } from './word-view-rows';

function row(id: string, values: Partial<FakeWordRow> = {}): FakeWordRow {
    return {
        id,
        spelling: id,
        kind: 'word',
        wordLists: [],
        known: false,
        canPlay: true,
        partOfSpeech: 'noun',
        name: false,
        likelyName: false,
        ...values
    };
}

const rows = [
    row('a', { occurrences: 9, jlpt: 5, frequencyRank: 100, meaning: 'snow', reading: 'ゆき' }),
    row('b', { occurrences: 7, jlpt: 3, known: true, wordLists: ['Cooking'] }),
    row('c', { occurrences: 5, kind: 'unrecognized', likelyName: true }),
    row('d', { occurrences: 3, name: true, frequencyRank: 9000 }),
    row('e', { occurrences: 1, jlpt: 3, partOfSpeech: 'verb' })
];
const ids = (list: readonly FakeWordRow[]) => list.map(item => item.id);

describe('word view rows', () => {
    it('combines filters with AND and the values of one filter with OR', () => {
        expect(ids(matching(rows, [{ property: 'jlpt', values: ['3', 'none'] }], ''))).toEqual([
            'b',
            'c',
            'd',
            'e'
        ]);
        expect(
            ids(
                matching(
                    rows,
                    [
                        { property: 'jlpt', values: ['3'] },
                        { property: 'partOfSpeech', values: ['verb'] }
                    ],
                    ''
                )
            )
        ).toEqual(['e']);
    });

    it('ignores a pill with nothing checked and filters Names, Word Lists and the search text', () => {
        expect(ids(matching(rows, [{ property: 'kind', values: [] }], ''))).toHaveLength(5);
        expect(ids(matching(rows, [{ property: 'names', values: ['without'] }], ''))).not.toContain(
            'd'
        );
        expect(ids(matching(rows, [{ property: 'wordList', values: ['Cooking'] }], ''))).toEqual([
            'b'
        ]);
        expect(ids(matching(rows, [], 'SNO'))).toEqual(['a']);
        // Katakana and full-width input find a word by its reading.
        expect(ids(matching(rows, [], 'ユキ'))).toEqual(['a']);
        expect(ids(matching(rows, [], 'ＳＮＯ'))).toEqual(['a']);
        expect(ids(matching(rows, [{ property: 'likelyName', values: ['yes'] }], ''))).toEqual([
            'c'
        ]);
    });

    it('takes a frequency range, with or without unranked words', () => {
        const range = { from: 50, to: 500, includeUnranked: false };

        expect(ids(matching(rows, [{ property: 'frequency', range }], ''))).toEqual(['a']);
        expect(
            ids(
                matching(
                    rows,
                    [{ property: 'frequency', range: { ...range, includeUnranked: true } }],
                    ''
                )
            )
        ).toEqual(['a', 'b', 'c', 'e']);
    });

    it('stands in a third of the unknown words by Occurrences for the Gap words, none once reached', () => {
        expect(gapWords(rows, true).size).toBe(0);

        const gap = gapWords(rows, false);

        expect([...gap]).toEqual(['a', 'c']);
        expect(ids(byKnown(rows, 'gap', gap))).toEqual(['a', 'c']);
        expect(ids(byKnown(rows, 'known', gap))).toEqual(['b']);
        expect(ids(byKnown(rows, 'unknown', gap))).toEqual(['a', 'c', 'd', 'e']);
    });

    it('sorts by a column with missing values last in both directions', () => {
        expect(ids(sorted(rows, { id: 'jlpt', desc: true }))).toEqual(['a', 'b', 'e', 'c', 'd']);
        // Only 'a' has a reading; the others follow it whichever the direction.
        expect(ids(sorted(rows, { id: 'reading', desc: false }))[0]).toBe('a');
        expect(ids(sorted(rows, { id: 'reading', desc: true }))[0]).toBe('a');
        expect(ids(sorted(rows, { id: 'occurrences', desc: false }))).toEqual([
            'e',
            'd',
            'c',
            'b',
            'a'
        ]);
        expect(ids(sorted(rows, { id: 'frequencyRank', desc: false }))).toEqual([
            'a',
            'd',
            'b',
            'c',
            'e'
        ]);
    });

    it('counts a selection of ids, or of all matching rows but the exceptions', () => {
        expect(selectedCount({ kind: 'ids', ids: new Set(['a', 'b']) }, 5)).toBe(2);
        expect(selectedCount({ kind: 'all', except: new Set(['a']) }, 5)).toBe(4);
        expect([...selectedIds({ kind: 'all', except: new Set(['a']) }, rows.slice(0, 3))]).toEqual(
            ['b', 'c']
        );
    });
});
