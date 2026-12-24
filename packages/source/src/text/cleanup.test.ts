import { describe, expect, it } from 'vitest';

import {
    type CleanupRule,
    cleanUp,
    dropLabels,
    dropMusicMarks,
    dropReadings,
    joinRepeats,
    widenKatakana
} from './cleanup';

const append = (mark: string): CleanupRule => ({
    apply: lines => lines.map(line => ({ ...line, text: line.text + mark }))
});

describe('cleanUp', () => {
    it('runs the rules in their order, and leaves out those for other formats', () => {
        const rules: CleanupRule[] = [
            append('1'),
            { ...append('2'), formats: [] },
            { ...append('3'), formats: ['text'] }
        ];

        expect(cleanUp([{ text: 'あ' }], 'text', rules)).toEqual([{ text: 'あ13' }]);
    });

    it('drops the Lines that hold nothing', () => {
        expect(cleanUp([{ text: '\u3000 ' }, { text: 'あ' }], 'text')).toEqual([{ text: 'あ' }]);
    });
});

describe('widenKatakana', () => {
    it.each([
        ['ﾊﾟﾝとｶﾞﾗｽ', 'パンとガラス'],
        ['｢ｱｰ､ｲ･ｳ｡｣', '「アー、イ・ウ。」'],
        ['あﾞっ', 'あ゛っ'],
        ['あﾟ', 'あ゜'],
        ['ＡＢＣ①㌔がｶﾞ', 'ＡＢＣ①㌔がガ']
    ])('reads %s as %s', (text, wide) => {
        expect(widenKatakana.apply([{ text, start: 5, end: 9 }])).toEqual([
            { text: wide, start: 5, end: 9 }
        ]);
    });
});

const block = (start: number, end: number, text = '待って。') => ({ start, end, text });

describe('joinRepeats', () => {
    it.each([
        ['touch', [block(0, 5), block(5, 9)], [block(0, 9)]],
        ['overlap', [block(0, 9), block(3, 5)], [block(0, 9)]],
        [
            'touch, with an empty one between',
            [block(0, 5), block(5, 5, ' '), block(5, 9)],
            [block(0, 9)]
        ],
        ['have a gap', [block(0, 5), block(6, 9)], [block(0, 5), block(6, 9)]],
        ['are out of order', [block(6, 9), block(0, 5)], [block(6, 9), block(0, 5)]],
        ['differ', [block(0, 5), block(5, 9, 'はい')], [block(0, 5), block(5, 9, 'はい')]]
    ])('looks at two blocks that %s', (_, blocks, joined) => {
        expect(joinRepeats.apply(blocks)).toEqual(joined);
    });

    it('keeps the same words of two people', () => {
        const lines = [block(0, 5, '（姉）はい。'), block(5, 9, '（弟）はい。')];

        expect(cleanUp(lines, 'srt')).toEqual([block(0, 5, 'はい。'), block(5, 9, 'はい。')]);
    });
});

it.each([
    [dropLabels, '（田中）はい', 'はい'],
    [dropLabels, '（田中）（小声で）はい', 'はい'],
    [dropLabels, '（田中（弟））はい', 'はい'],
    [dropLabels, '朝だ。\n-（みのり）はい', '朝だ。\n-はい'],
    [dropLabels, 'はい（笑）', 'はい（笑）'],
    [dropLabels, '(田中)はい', '(田中)はい'],
    [dropReadings, '咆哮(ほうこう)と林檎（リンゴ）', '咆哮と林檎'],
    [dropReadings, '佐々木(ささき)', '佐々木'],
    [dropReadings, '山田（三十）と海（　）とパン(ぱん)', '山田（三十）と海（　）とパン(ぱん)'],
    [dropLabels, '- （みのり）はい', '- はい'],
    [dropMusicMarks, '♪～ 夜の海へ ～♪', '  夜の海へ  '],
    [dropMusicMarks, '行くよ～♪', '行くよ～ '],
    [dropMusicMarks, 'ねえ～', 'ねえ～']
])('%# cleans %s', (rule, text, clean) => {
    expect(rule.apply([{ text }])).toEqual([{ text: clean }]);
});

it('keeps the labels and the marks of a plain text', () => {
    const lines = [{ text: '　（一）♪はじめに' }, { text: '（二）-' }];

    expect(cleanUp(lines, 'text')).toEqual(lines);
});

it.each([
    ['♪（女性）夜の海へ', '夜の海へ'],
    ['\u202A（田中）はい\u202C', 'はい'],
    ['-（田中）\nはい', 'はい']
])('cleans the subtitle %s with all rules in their order', (text, clean) => {
    expect(cleanUp([{ text }], 'srt')).toEqual([{ text: clean }]);
});
