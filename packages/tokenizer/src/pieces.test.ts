import type { Token } from 'lindera';
import { describe, expect, it, vi } from 'vitest';

import { readPieces } from './pieces';
import { indexUserWords } from './user-words';

const none = indexUserWords([]);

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

    return readPieces(text, none, () => tokens).map(({ kind, start, length }) => [
        text.slice(start, start + length),
        kind
    ]);
};

describe('readPieces', () => {
    it('reads each part between spaces alone, and keeps its place in the text', () => {
        const tokenize = vi.fn<(phrase: string) => Token[]>(phrase => [token(phrase)]);

        const pieces = readPieces(' 𠮷野へ　行く  灯', none, tokenize);

        expect(tokenize.mock.calls).toEqual([['𠮷野へ'], ['行く'], ['灯']]);
        expect(pieces.map(({ start, length }) => [start, length])).toEqual([
            [1, 4],
            [6, 2],
            [10, 1]
        ]);
    });

    it('cuts a phrase that does not end, and keeps the places after the cut', () => {
        const pieces = readPieces('あ'.repeat(2001), none, phrase => [token(phrase)]);

        expect(pieces.map(({ start, length }) => [start, length])).toEqual([
            [0, 2000],
            [2000, 1]
        ]);
    });

    it('drops every token without kana or kanji', () => {
        expect(
            read(token('ＡＢ'), token('12'), token('…'), token('ー'), token('々'), token('x', true))
        ).toEqual([['々', 'lexeme']]);
    });

    it.each([
        ['one part of two characters', [token('ネー'), token('リエ')], ['ネーリエ']],
        ['one unknown part', [token('ギルド'), token('メピア', true)], ['ギルドメピア']],
        [
            'every part after a join',
            [token('ア'), token('ランク'), token('アップ')],
            ['アランクアップ']
        ],
        ['no two long known words', [token('ランク'), token('アップ')], ['ランク', 'アップ']],
        [
            'nothing across other text',
            [token('ネー'), token('と'), token('リエ')],
            ['ネー', 'と', 'リエ']
        ],
        ['no hiragana', [token('ネー'), token('りえ')], ['ネー', 'りえ']]
    ])('joins katakana: %s', (_case, tokens, texts) => {
        expect(read(...tokens).map(([text]) => text)).toEqual(texts);
    });

    it('tells words and unknown text apart', () => {
        expect(read(token('古い'), token('餽', true), token('ネー'), token('リエ'))).toEqual([
            ['古い', 'lexeme'],
            ['餽', 'unrecognized'],
            ['ネーリエ', 'unrecognized']
        ]);
        expect(readPieces('ネーリエ', none, () => [token('ネー'), token('リエ')])).toMatchObject([
            { joined: true }
        ]);
        expect(readPieces('餽', none, () => [token('餽', true)])).toMatchObject([
            { joined: false }
        ]);
    });

    it('joins no katakana across a tab, which Lindera skips', () => {
        const pieces = readPieces('ネー\tリエ', none, () => [token('ネー'), token('リエ')]);

        expect(pieces).toMatchObject([
            { start: 0, length: 2 },
            { start: 3, length: 2 }
        ]);
    });

    it('keeps the places after half of a surrogate pair', () => {
        const pieces = readPieces('本\uD83D本', none, () =>
            ['本', '\uFFFD', '本'].map(surface => token(surface))
        );

        expect(pieces.map(({ start }) => start)).toEqual([0, 2]);
    });

    it('counts 〆 as Japanese', () => {
        expect(read(token('〆'))).toEqual([['〆', 'lexeme']]);
    });
});

/** The text of each piece, with a star before a word of the learner. */
const find = (text: string, words: string[]) =>
    readPieces(text, indexUserWords(words), part => [token(part)]).map(
        ({ kind, start, length }) =>
            `${kind === 'userWord' ? '*' : ''}${text.slice(start, start + length)}`
    );

describe('words of the learner', () => {
    it.each([
        [
            'the longest over both of its halves',
            ['水篠', '旬', '水篠旬'],
            '水篠旬が',
            ['*水篠旬', 'が']
        ],
        [
            'the longest over one that starts before it',
            ['古い', 'い本屋'],
            '古い本屋',
            ['古', '*い本屋']
        ],
        ['the first of two as long', ['古い', 'い本'], '古い本', ['*古い', '本']],
        ['each time it appears', ['旅'], '旅の旅', ['*旅', 'の', '*旅']],
        ['only its exact text', ['気がする'], '気がした', ['気がした']],
        ['with quotes and commas', ['古"い,'], '古"い,本', ['*古"い,', '本']],
        ['never across a space', ['古い 本'], '古い 本', ['古い', '本']],
        ['never without Japanese script', ['OK', ''], '本OK', ['本OK']],
        ['apart from katakana beside it', ['ネーリエ'], 'ネーリエカ', ['*ネーリエ', 'カ']]
    ])('win: %s', (_case, words, text, pieces) => {
        expect(find(text, words)).toEqual(pieces);
    });
});
