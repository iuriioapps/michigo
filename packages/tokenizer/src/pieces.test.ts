import type { Token } from 'lindera';
import { describe, expect, it, vi } from 'vitest';

import { USER_WORD, readPieces } from './pieces';

const token = (surface: string, isUnknown = false, details = ['名詞']): Token => ({
    surface,
    isUnknown,
    details,
    byteStart: 0,
    byteEnd: 0,
    position: 0,
    wordId: 0
});
/** Reads one phrase that the tokenizer cut into `tokens`, as the text and kind of each piece. */
const read = (...tokens: Token[]) => {
    const text = tokens.map(({ surface }) => surface).join('');

    return readPieces(text, () => tokens).map(({ kind, start, length }) => [
        text.slice(start, start + length),
        kind
    ]);
};

describe('readPieces', () => {
    it('reads each part between spaces alone, and keeps its place in the text', () => {
        const tokenize = vi.fn<(phrase: string) => Token[]>(phrase => [token(phrase)]);

        const pieces = readPieces(' 𠮷野へ　行く  灯', tokenize);

        expect(tokenize.mock.calls).toEqual([['𠮷野へ'], ['行く'], ['灯']]);
        expect(pieces.map(({ start, length }) => [start, length])).toEqual([
            [1, 4],
            [6, 2],
            [10, 1]
        ]);
    });

    it('drops every token without kana or kanji', () => {
        expect(
            read(token('ＡＢ'), token('12'), token('…'), token('ー'), token('々'), token('x', true))
        ).toEqual([['々', 'lexeme']]);
    });

    it.each([
        ['one part of two characters', [token('ゼー'), token('リエ')], ['ゼーリエ']],
        ['one unknown part', [token('ギルド'), token('メピア', true)], ['ギルドメピア']],
        [
            'every part after a join',
            [token('ア'), token('ランク'), token('アップ')],
            ['アランクアップ']
        ],
        ['no two long known words', [token('ランク'), token('アップ')], ['ランク', 'アップ']],
        [
            'nothing across other text',
            [token('ゼー'), token('と'), token('リエ')],
            ['ゼー', 'と', 'リエ']
        ],
        ['no hiragana', [token('ゼー'), token('りえ')], ['ゼー', 'りえ']],
        [
            'no word of the learner',
            [token('ゼーリエ', false, [USER_WORD]), token('カ')],
            ['ゼーリエ', 'カ']
        ]
    ])('joins katakana: %s', (_case, tokens, texts) => {
        expect(read(...tokens).map(([text]) => text)).toEqual(texts);
    });

    it('tells words, words of the learner and unknown text apart', () => {
        expect(
            read(
                token('古い'),
                token('封魔鉱', false, [USER_WORD]),
                token('餽', true),
                token('ゼー'),
                token('リエ')
            )
        ).toEqual([
            ['古い', 'lexeme'],
            ['封魔鉱', 'userWord'],
            ['餽', 'unrecognized'],
            ['ゼーリエ', 'unrecognized']
        ]);
        expect(readPieces('ゼーリエ', () => [token('ゼー'), token('リエ')])).toMatchObject([
            { joined: true }
        ]);
        expect(readPieces('餽', () => [token('餽', true)])).toMatchObject([{ joined: false }]);
    });
});
