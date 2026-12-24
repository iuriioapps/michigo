import { describe, expect, it } from 'vitest';

import { type CleanupRule, cleanUp, widenKatakana } from './cleanup';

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
