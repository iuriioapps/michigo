import { describe, expect, it } from 'vitest';

import { blocksOf, kanaOf, markKnown } from './stored-text';

const lines = [
    [['「旅だ、ネーリエ」', [1, 1, 7, 70, 2, 1, 8, 80, 4, 4, 0, 0]] as const],
    [['旅。', [0, 1, 7, 70]] as const, ['𠮷野へ', []] as const]
];

/** A Sentence of `count` words. */
const sentence = (count: number) =>
    ['旅'.repeat(count), Array.from({ length: count }, (_, at) => [at, 1, 7, 70]).flat()] as const;

describe('blocksOf', () => {
    it('keeps every character, and names each word by its id', () => {
        const blocks = blocksOf(lines);

        expect(blocks[0]?.sentences[0]?.tokens).toEqual([
            { text: '「', wordId: null },
            { text: '旅', wordId: '7', spellingId: 70 },
            { text: 'だ', wordId: '8', spellingId: 80 },
            { text: '、', wordId: null },
            { text: 'ネーリエ', wordId: 'piece-ネーリエ', unrecognized: true },
            { text: '」', wordId: null }
        ]);
        expect(blocks[1]?.sentences.map(({ tokens }) => tokens.map(({ text }) => text))).toEqual([
            ['旅', '。'],
            ['𠮷野へ']
        ]);
    });

    it('draws a deleted word as plain text', () => {
        const [block] = blocksOf([[['旅', [0, 1, 0, 70]]]]);

        expect(block?.sentences[0]?.tokens).toEqual([{ text: '旅', wordId: null }]);
    });

    it('cuts a long Line at a Sentence, and a Sentence only when it is longer than a block', () => {
        const blocks = blocksOf([[sentence(300), sentence(150), sentence(300), sentence(1100)]]);

        expect(blocks.map(({ sentences }) => sentences.map(({ tokens }) => tokens.length))).toEqual(
            [[300, 150], [300], [500], [500], [100]]
        );
        const ids = blocks.flatMap(({ id, sentences }) => [id, ...sentences.map(one => one.id)]);
        expect(new Set(ids).size).toBe(ids.length);
    });
});

describe('markKnown', () => {
    it('marks the words that are not Known, and keeps a block that does not change', () => {
        const blocks = markKnown(blocksOf(lines), [7]);
        const unknown = blocks.flatMap(({ sentences }) =>
            sentences.flatMap(({ tokens }) => tokens.filter(token => token.unknown))
        );

        expect(unknown.map(({ text }) => text)).toEqual(['だ']);
        const next = markKnown(blocks, [7, 8]);
        expect(next[0]).not.toBe(blocks[0]);
        expect(next[1]).toBe(blocks[1]);
    });

    it('marks nothing before the Known words are read', () => {
        const blocks = blocksOf(lines);

        expect(markKnown(blocks, undefined)).toEqual(blocks);
    });
});

describe('kanaOf', () => {
    it.each([
        ['旅', 'タビ', 'たび'],
        ['リンゴ', 'リンゴ', 'リンゴ'],
        ['凄い', 'スゲー', 'すげー']
    ])('reads %s', (text, reading, kana) => {
        expect(kanaOf({ id: 1, text, reading })).toBe(kana);
    });
});
