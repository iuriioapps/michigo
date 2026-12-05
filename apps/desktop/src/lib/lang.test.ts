import { describe, expect, it } from 'vitest';

import { textLang } from './lang';

describe('textLang', () => {
    it('marks text with kana or kanji as Japanese', () => {
        expect(textLang('葬送のフリーレン')).toBe('ja');
        expect(textLang('ひらがな')).toBe('ja');
        expect(textLang('カタカナ')).toBe('ja');
        expect(textLang('漢字')).toBe('ja');
        expect(textLang('Frieren 2期')).toBe('ja');
    });

    it('leaves other text to the document language', () => {
        expect(textLang('Frieren')).toBeUndefined();
        expect(textLang('')).toBeUndefined();
        expect(textLang('１２３')).toBeUndefined();
    });
});
