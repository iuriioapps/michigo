import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { type SourceInput, readSource } from './read';

const read = async (encoding: string) =>
    readSource({
        content: await readFile(
            path.join(import.meta.dirname, 'fixtures', `market.${encoding}.txt`)
        ),
        extension: '.txt'
    });

const paste = (content: string) => readSource({ content, extension: '' });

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

    it('keeps the rest of a file whose mark names the encoding of a damaged one', () => {
        const content = Buffer.concat([Buffer.from('\uFEFFねこ'), Buffer.from([0xff])]);

        expect(readSource({ content, extension: '.txt' }).lines).toMatchObject([
            { text: 'ねこ\uFFFD' }
        ]);
    });

    it.each<[string, SourceInput['content'], string]>([
        ['a picture', Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), 'source.unreadable'],
        ['bytes that no encoding has', Buffer.from('ff80ff', 'hex'), 'source.unreadable'],
        ['a marked file that is no text', Buffer.from('fffe00000000', 'hex'), 'source.unreadable'],
        ['an empty file', Buffer.alloc(0), 'source.noJapanese'],
        ['text in another language', 'Only English here.', 'source.noJapanese'],
        ['blank text', ' \n\u3000\n', 'source.noJapanese']
    ])('refuses %s', (_, content, code) => {
        expect(() => readSource({ content, extension: '' })).toThrow(code);
    });

    it('makes a Line of each paragraph, whatever ends it', () => {
        expect(paste('一\r\n二\r三\u2028四\n\n五').lines.map(({ text }) => text)).toEqual([
            '一',
            '二',
            '三',
            '四',
            '五'
        ]);
    });

    it('splits the text after cleanup', () => {
        expect(paste('ｶﾞﾗｽだ｡ﾈｺだ').lines).toEqual([
            {
                text: 'ガラスだ。ネコだ',
                sentences: [
                    { start: 0, text: 'ガラスだ。' },
                    { start: 5, text: 'ネコだ' }
                ]
            }
        ]);
    });
});
