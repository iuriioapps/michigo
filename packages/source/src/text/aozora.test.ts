import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { readSource } from './read';

const read = (content: string) => readSource({ content }).lines.map(({ text }) => text);

describe('a text with the notation of Aozora Bunko', () => {
    it('keeps only the work of a Shift_JIS file', async () => {
        const file = path.join(import.meta.dirname, 'fixtures', 'aozora.shift-jis.txt');
        const { format, lines } = readSource({
            content: await readFile(file),
            fileName: 'aozora.txt'
        });

        expect(format).toBe('text');
        expect(lines.map(({ text }) => text)).toEqual([
            '一',
            '　夜が明けて、市場へ行った。',
            '　ガラス玉を摑んで、人々が笑う。',
            '　「ねこ」は※を見ている。',
            '　雨が降った。'
        ]);
    });

    it.each([
        ['a reading after kanji', '仝々《どうどう》と市場《いちば》へ', '仝々と市場へ'],
        ['a reading in Latin', '麦酒《beer》を飲む', '麦酒を飲む'],
        ['a base with a bar', '赤い｜青いガラス《めがね》', '赤い青いガラス'],
        ['a note inside a note', '猫［＃「※［＃「魚＋占」、第3水準1-94-43］」に傍点］だ', '猫だ'],
        ['a note that quotes brackets', '表［＃「［表］」はキャプション］だ', '表だ'],
        ['a reading after a variant of a kanji', '葛\u{E0100}《かつら》だ', '葛\u{E0100}だ'],
        ['a code point that is no character', '猫※［＃「猫」、U+D842］だ', '猫※だ'],
        ['a kanji by its code point', '※［＃「土＋口」、U+20BB7］野家《よしのや》だ', '𠮷野家だ']
    ])('removes %s', (_, text, clean) => {
        expect(read(text)).toEqual([clean]);
    });

    it.each([
        ['a quotation', '彼は《おはよう》と言った。'],
        ['a title after kanji', '雑誌《朝の市場》を買う。'],
        ['speech after kanji', '彼《おはよう！》と言った。'],
        ['a bar far before a title', '朝の話｜ブログ\u3000今日は《ゆき》を見た。'],
        ['an empty pair', '漢字《》だ'],
        ['a bar with no reading', '朝｜夜'],
        ['a bracket that never closes', '市場《いちば'],
        ['a sentence about a base text', 'この底本：は古い。']
    ])('leaves %s as it is', (_, text) => {
        expect(read(text)).toEqual([text]);
    });

    it('leaves out the title of a file with a colophon and no table of symbols', () => {
        expect(
            read('朝の市場\n青木みどり\n\n夜が明けた。\n\n底本：「朝の市場」\n入力：青木')
        ).toEqual(['夜が明けた。']);
    });

    it('keeps the text when the table of symbols never ends', () => {
        expect(read('【テキスト中に現れる記号について】\n夜が明けた。')).toContain('夜が明けた。');
    });

    it('keeps the first paragraphs of a copied work', () => {
        const work = ['　夜が明けた。', '　雨が降った。', '　猫が鳴いた。'];

        expect(read(`${work.join('\n')}\n\n　二章だ。\n\n底本：「朝の市場」`)).toEqual([
            ...work,
            '　二章だ。'
        ]);
        expect(read(`${work.join('\n')}\n\n\n底本：みどり文庫\n入力：青木`)).toEqual(work);
        // Without a full stop too, when there are many: a poem.
        const poem = ['朝', '昼', '夕', '夜', '春', '夏', '秋'];
        expect(read(`${poem.join('\n')}\n\n冬\n\n底本：「四季」`)).toEqual([...poem, '冬']);
    });

    it.each([
        ['names its base text first', ['作品：朝の市場', '底本：みどり文庫', '', '夜が明けた。']],
        [
            'names its base text in the middle',
            ['本を比べた。', '', '底本：みどり文庫の版だ。', '感想だ。']
        ],
        ['is all title and colophon', ['朝の市場', '', '底本：「朝の市場」']],
        [
            'speaks of the table',
            [
                '感想だ。',
                '【テキスト中に現れる記号について】という欄がある。',
                '----------',
                '続きだ。'
            ]
        ]
    ])('keeps a text that %s', (_, lines) => {
        expect(read(lines.join('\n'))).toEqual(lines.filter(line => line !== ''));
    });
});
