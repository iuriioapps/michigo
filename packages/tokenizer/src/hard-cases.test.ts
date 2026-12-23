import { Mode, Tokenizer } from 'lindera';
import { describe, expect, it } from 'vitest';

import { TOKENIZER_BUILD } from './build';
import { openDictionary } from './dictionary';
import { type LexemePiece, readPieces } from './pieces';
import { realDictionary } from './test/dictionary';
import { openUserDictionary } from './user-dictionary';

const read = (text: string, userWords: string[] = []) => {
    const dictionary = openDictionary(realDictionary, TOKENIZER_BUILD);
    const tokenizer = new Tokenizer(
        dictionary,
        Mode.normal(),
        openUserDictionary(userWords, dictionary)
    );

    return readPieces(text, phrase => tokenizer.tokenize(phrase));
};

const words = (text: string) =>
    read(text).filter((piece): piece is LexemePiece => piece.kind === 'lexeme');
const texts = (text: string, userWords?: string[]) =>
    read(text, userWords).map(({ kind, start, length }) => [
        text.slice(start, start + length),
        kind
    ]);

// The cases that decided what a word is, on the real UniDic 2025.12.
describe.skipIf(realDictionary === '')('the real Tokenizer dictionary', () => {
    it.each([
        ['すごい', 'すごい'],
        ['凄い', '凄い'],
        ['スゴイ', 'スゴイ'],
        ['すごく', 'すごい'],
        // The spoken form counts as the word, and is no Spelling of its own.
        ['すげぇ', 'すごい']
    ])('reads %s as the word 凄い, spelled %s', (text, spelling) => {
        expect(words(text)).toMatchObject([
            { lexeme: '凄い', lexemeReading: 'スゴイ', spelling, spellingReading: 'スゴイ' }
        ]);
    });

    it('gives each Spelling of a word its own reading', () => {
        expect(['みんな', '皆'].flatMap(words)).toMatchObject([
            { lexeme: '皆', lexemeReading: 'ミナ', spelling: 'みんな', spellingReading: 'ミンナ' },
            { lexeme: '皆', lexemeReading: 'ミナ', spelling: '皆', spellingReading: 'ミナ' }
        ]);
    });

    it('describes an inflected form', () => {
        expect(words('読んで')[0]).toMatchObject({
            spelling: '読む',
            reading: 'ヨン',
            partOfSpeech: ['動詞', '一般'],
            conjugationType: '五段-マ行',
            conjugationForm: '連用形-撥音便'
        });
    });

    it('joins a katakana name that UniDic cuts, and keeps the words it knows', () => {
        expect(texts('ゼーリエとフリーレンがランクアップ')).toEqual([
            ['ゼーリエ', 'unrecognized'],
            ['と', 'lexeme'],
            ['フリーレン', 'lexeme'],
            ['が', 'lexeme'],
            ['ランク', 'lexeme'],
            ['アップ', 'lexeme']
        ]);
    });

    it('drops Latin text, digits and symbols, and keeps what stands between them', () => {
        expect(texts('abc ２０２５年、OK！').map(([text]) => text)).toEqual(['年']);
    });

    it('reports Japanese text that nothing knows', () => {
        expect(texts('餽鱻を')).toEqual([
            ['餽鱻', 'unrecognized'],
            ['を', 'lexeme']
        ]);
    });

    it('lets the longest word of the learner win, by its exact text', () => {
        const own = ['魔法使い', '大魔法使い', '気がする', 'ゼーリエ', '古"い', 'a b', ''];

        expect(texts('大魔法使いと魔法使いゼーリエ', own)).toEqual([
            ['大魔法使い', 'userWord'],
            ['と', 'lexeme'],
            ['魔法使い', 'userWord'],
            ['ゼーリエ', 'userWord']
        ]);
        expect(texts('気がする', own)).toEqual([['気がする', 'userWord']]);
        expect(texts('気がした', own)[0]).toEqual(['気', 'lexeme']);
        expect(texts('古"い', own)).toEqual([['古"い', 'userWord']]);
    });
});
