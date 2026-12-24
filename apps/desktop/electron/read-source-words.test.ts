import type { LexemePiece, Piece } from '@michigo/tokenizer';
import { describe, expect, it } from 'vitest';

import { readSourceWords } from './read-source-words';

const lexeme = (start: number, text: string): LexemePiece => ({
    kind: 'lexeme',
    start,
    length: text.length,
    lexeme: text,
    lexemeReading: 'ヨミ',
    spelling: text,
    spellingReading: 'ヨミ',
    reading: 'ヨミ',
    partOfSpeech: ['名詞', '普通名詞'],
    conjugationType: '',
    conjugationForm: ''
});

const PIECES: Record<string, Piece[]> = {
    '猫と犬。': [lexeme(0, '猫'), lexeme(2, '犬')],
    'ネーリエは魔法使い。': [
        { kind: 'unrecognized', start: 0, length: 4, joined: true },
        { kind: 'userWord', start: 5, length: 4 }
    ],
    '犬。': [lexeme(0, '犬')]
};

describe('readSourceWords', () => {
    it('lists each word once and places every occurrence in its Sentence', () => {
        const read = readSourceWords(
            { content: '猫と犬。ネーリエは魔法使い。\n犬。' },
            text => PIECES[text] ?? []
        );

        const word = { kind: 'lexeme', lexemeReading: 'ヨミ', partOfSpeech: '名詞-普通名詞' };
        expect(read.lines).toHaveLength(2);
        expect(read.words).toEqual([
            { ...word, lexeme: '猫', spelling: '猫', spellingReading: 'ヨミ' },
            { ...word, lexeme: '犬', spelling: '犬', spellingReading: 'ヨミ' },
            { kind: 'unrecognized', text: 'ネーリエ', joined: true },
            { kind: 'userWord', text: '魔法使い' }
        ]);
        expect([...read.occurrences]).toEqual(
            [
                [0, 0, 1, 0],
                [0, 2, 1, 1],
                [1, 0, 4, 2],
                [1, 5, 4, 3],
                [2, 0, 1, 1]
            ].flat()
        );
    });
});
