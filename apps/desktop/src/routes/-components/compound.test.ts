import type { SourceLine } from '@michigo/core/schemas';
import { describe, expect, it } from 'vitest';

import { readingIn, runOf } from './compound';
import { blocksOf } from './stored-text';

describe('runOf', () => {
    // 小さな村。| 朝 夜、星 on one Line, and 月 on the next.
    const lines: SourceLine[] = [
        [
            ['小さな村。', [0, 3, 1, 1, 3, 1, 2, 2]],
            ['朝 夜、星', [0, 1, 3, 3, 2, 1, 4, 4, 4, 1, 5, 5]]
        ],
        [['月', [0, 1, 6, 6]]]
    ];
    const blocks = blocksOf(lines);
    // Every part of the text has a place: 小さな 0, 村 1, 。 2, 朝 3, the space 4, 夜 5, 、 6, 星 7, 月 8.
    const textOf = (anchor: number, focus: number) => runOf(blocks, { anchor, focus })?.text;

    it('joins adjacent words from either end, with what stands between them', () => {
        expect(textOf(0, 1)).toBe('小さな村');
        expect(textOf(1, 0)).toBe('小さな村');
        expect(textOf(5, 7)).toBe('夜、星');
        expect(runOf(blocks, { anchor: 5, focus: 7 })?.parts.map(({ text }) => text)).toEqual([
            '夜',
            '星'
        ]);
    });

    it.each([
        ['one word', 0, 0],
        ['a word and its punctuation', 1, 2],
        ['two Sentences', 1, 3],
        ['two phrases', 3, 5],
        ['two Lines', 7, 8]
    ])('refuses %s', (_, anchor, focus) => {
        expect(textOf(anchor, focus)).toBeUndefined();
    });

    it('joins words where a long Sentence is cut for the page', () => {
        const long: SourceLine[] = [
            [['山'.repeat(501), Array.from({ length: 501 }, (_, at) => [at, 1, 1, 1]).flat()]]
        ];

        expect(runOf(blocksOf(long), { anchor: 499, focus: 500 })?.text).toBe('山山');
        expect(runOf(blocksOf(long), { anchor: 0, focus: 200 })).toBeUndefined();
    });
});

describe('readingIn', () => {
    it.each([
        ['冒険', '冒険', 'ボウケン', 'ぼうけん'],
        ['倒し', '倒す', 'タオス', 'たおし'],
        ['小さな', '小さな', 'チイサナ', 'ちいさな'],
        ['ロアン', undefined, '', 'ロアン'],
        ['でし', 'です', 'デス', 'でし'],
        ['来る', '来る', 'クル', 'くる'],
        // Its letters do not tell.
        ['来', '来る', 'クル', undefined],
        ['来よう', '来る', 'クル', undefined],
        ['一人', '1人', 'ヒトリ', undefined],
        ['魔王', undefined, '', undefined],
        ['星見', '星見', '', undefined]
    ])('reads %s, a form of %s, as the text writes it', (text, lemma, reading, expected) => {
        expect(
            readingIn(text, lemma === undefined ? undefined : { id: 1, text: lemma, reading })
        ).toBe(expected);
    });
});
