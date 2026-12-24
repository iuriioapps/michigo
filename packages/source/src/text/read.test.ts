import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { SOURCE_TEXT_MAX_LENGTH } from '@michigo/core/schemas';

import { type SourceInput, readSource } from './read';

const fixture = (encoding: string) =>
    path.join(import.meta.dirname, 'fixtures', `market.${encoding}.txt`);

const read = async (encoding: string) =>
    readSource({ content: await readFile(fixture(encoding)), fileName: 'market.TXT' });

const paste = (content: string) => readSource({ content });

describe('readSource', () => {
    it.each(['utf-8', 'utf-8-bom', 'utf-16le-bom', 'utf-16be-bom', 'shift-jis', 'euc-jp'])(
        'reads a file in %s',
        async encoding => {
            const { format, lines } = await read(encoding);

            expect(format).toBe('text');
            expect(lines.map(({ text }) => text)).toEqual([
                '朝の市場で、赤いりんごを三つ買った。',
                'ネコが「おはよう！」と鳴いた。',
                '　雨はもう止んでいる。'
            ]);
        }
    );

    // Valid Shift_JIS too, which reads them as half-width katakana.
    it.each([
        ['a4eaa4f3a4b4a4f2a4aba4c3a4bfa1a3', 'りんごをかった。'],
        ['b4c1bbfa', '漢字']
    ])('reads the bytes %s as the EUC-JP they are', (bytes, text) => {
        const content = Buffer.from(bytes, 'hex');

        expect(readSource({ content, fileName: 'market.TXT' }).lines).toMatchObject([{ text }]);
    });

    it.each(['utf-8', 'shift-jis', 'euc-jp'])(
        'reads a file in %s with a damaged byte',
        async encoding => {
            const whole = await readFile(fixture(encoding));
            const damaged = Buffer.from(whole);
            damaged[3] = 0xff;

            const { lines } = readSource({
                content: Buffer.concat([damaged, whole, whole, whole]),
                fileName: 'market.TXT'
            });

            expect(lines.at(-1)?.text).toBe('　雨はもう止んでいる。');
            expect(lines).toHaveLength(12);
        }
    );

    it('keeps the rest of a file whose mark names the encoding of a damaged one', () => {
        const content = Buffer.concat([Buffer.from('\uFEFFねこ'), Buffer.from([0xff])]);

        expect(readSource({ content, fileName: 'market.TXT' }).lines).toMatchObject([
            { text: 'ねこ\uFFFD' }
        ]);
    });

    it.each<[string, SourceInput['content'], string]>([
        ['a picture', Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), 'source.unreadable'],
        ['bytes that no encoding has', Buffer.from('ff80ff', 'hex'), 'source.unreadable'],
        ['a marked file that is no text', Buffer.from('fffe00000000', 'hex'), 'source.unreadable'],
        ['an empty file', Buffer.alloc(0), 'source.noJapanese'],
        ['text in another language', 'Only English here.', 'source.noJapanese'],
        ['blank text', ' \n\u3000\n', 'source.noJapanese'],
        ['a text that is too long', 'あ'.repeat(SOURCE_TEXT_MAX_LENGTH + 1), 'source.tooLong'],
        ['too many blank lines', `あ${'\n'.repeat(SOURCE_TEXT_MAX_LENGTH)}`, 'source.tooLong']
    ])('refuses %s', (_, content, code) => {
        expect(() => readSource({ content })).toThrow(code);
    });

    it('makes a Line of each paragraph, whatever ends it', () => {
        expect(paste('\uFEFF一\r\n二\r三\u2028四\n\n五').lines.map(({ text }) => text)).toEqual([
            '一',
            '二',
            '三',
            '四',
            '五'
        ]);
    });

    it('counts the length after cleanup', () => {
        const notes = '［＃改ページ］'.repeat(SOURCE_TEXT_MAX_LENGTH / 5);

        expect(paste(`${notes}あ`).lines).toMatchObject([{ text: 'あ' }]);
    });

    it('splits the text after cleanup', () => {
        expect(paste('ｶﾞﾗｽだ｡ﾈｺだ').lines).toEqual([
            {
                text: 'ガラスだ。ネコだ',
                sentences: [
                    { offset: 0, text: 'ガラスだ。' },
                    { offset: 5, text: 'ネコだ' }
                ]
            }
        ]);
    });
});
