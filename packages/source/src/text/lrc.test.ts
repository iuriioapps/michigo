import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { lrc } from './lrc';
import { readSource } from './read';

describe('LRC', () => {
    it('reads a song as it is sung', async () => {
        const { format, lines } = readSource({
            content: await readFile(path.join(import.meta.dirname, 'fixtures', 'song.lrc')),
            fileName: 'song.lrc'
        });

        expect(format).toBe('lrc');
        expect(lines.map(({ start, text }) => [start, text])).toEqual([
            [1000, '夜の海へ行く'],
            [5500, '波が歌う'],
            [10_000, '星が 落ちる'],
            [20_500, '波が歌う'],
            // The second voice is sung too, so its brackets are no label.
            [62_300, '（ああ）朝だ']
        ]);
    });

    it.each([
        ['a time without a fraction', '[1:02]朝', [{ start: 62_000, text: '朝' }]],
        [
            'the time of each word in square brackets',
            '[00:01.00]朝[00:02.00]だ',
            [{ start: 1000, text: '朝だ' }]
        ],
        [
            'a line under another one',
            '[00:05.00]夜\n[00:01.00]朝\nだ',
            [{ start: 1000, text: '朝' }, { text: 'だ' }, { start: 5000, text: '夜' }]
        ],
        [
            'tags with any name, and with brackets',
            '[ti:朝 [short]]\n[artist:青木]\n[kana:1あさ]\n[#:x]\n[00:01.1234]朝',
            [{ start: 1123, text: '朝' }]
        ],
        ['words in brackets', '[00:01.00][二番]朝', [{ start: 1000, text: '[二番]朝' }]]
    ])('reads %s', (_, text, lines) => {
        expect(lrc.parse(text)).toEqual(lines);
    });

    it.each([
        ['[00:01.00]朝', 'lrc'],
        ['\n[ti:朝]\n[00:01.00]朝', 'lrc'],
        ['[10:30] 青木：おはよう', 'text'],
        ['[メモ] 朝', 'text'],
        ['[artist:青木]\n[00:01]朝', 'lrc'],
        ['[Memo: 朝]\n夜', 'text']
    ])('tells whether the pasted text "%s" is one', (content, format) => {
        expect(readSource({ content }).format).toBe(format);
    });

    it('refuses a line with too many times before it reads them all', () => {
        const start = performance.now();
        const content = `${'[0:01]'.repeat(80_000)}${'あ'.repeat(170_000)}`;

        expect(() => readSource({ content, fileName: 'song.lrc' })).toThrow('source.tooLong');
        expect(performance.now() - start).toBeLessThan(3000);
    });
});
