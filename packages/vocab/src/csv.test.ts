import { describe, expect, it } from 'vitest';

import { csvOf } from './csv';

const header =
    '\uFEFFWord,Reading,Known,Translation,Note,Word Lists,Part of speech,JLPT level,Frequency rank,Occurrences\r\n';
const word = {
    text: '朝',
    reading: 'アサ',
    known: true,
    translation: '',
    note: '',
    partOfSpeech: '名詞',
    occurrences: 2
};

describe('the CSV of an export', () => {
    it('has the fixed columns, and only them when there is no word', () => {
        expect(csvOf([])).toBe(header);
        expect(csvOf([word], false)).not.toMatch(/Occurrences|2\r\n/);
        expect(csvOf([{ ...word, translation: 'morning', note: 'a\nb' }])).toBe(
            `${header}朝,あさ,Yes,morning,"a\nb",,名詞,,,2\r\n`
        );
        expect(csvOf([word, { ...word, text: 'の', reading: '', known: false }])).toBe(
            `${header}朝,あさ,Yes,,,,名詞,,,2\r\nの,,No,,,,名詞,,,2\r\n`
        );
    });

    it.each([
        ['a,b', '"a,b"'],
        ['a"b', '"a""b"'],
        ['a\nb', '"a\nb"'],
        ['#a', '"#a"'],
        ['a;b', 'a;b']
    ])('writes the field %j as %j', (text, field) => {
        expect(csvOf([{ ...word, text }])).toBe(`${header}${field},あさ,Yes,,,,名詞,,,2\r\n`);
    });
});
