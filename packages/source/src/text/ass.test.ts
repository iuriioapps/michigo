import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { ass } from './ass';
import { readSource } from './read';

const read = async (fileName: string) => {
    const { format, lines } = readSource({
        content: await readFile(path.join(import.meta.dirname, 'fixtures', fileName)),
        fileName
    });

    return { format, lines: lines.map(({ start, end, text }) => [start, end, text]) };
};

const event = (text: string, start = '0:00:01.00', end = '0:00:02.00') =>
    `Dialogue: 0,${start},${end},Main,,0,0,0,,${text}`;
const events = (...lines: string[]) => ['[Events]', ...lines].join('\n');
const parse = (text: string) => ass.parse(text).map(line => line.text);

describe('ASS and SSA', () => {
    it('reads an ASS file with everything that is no text', async () => {
        await expect(read('subtitles.ass')).resolves.toEqual({
            format: 'ass',
            lines: [
                [1000, 3500, 'いらっしゃいませ。'],
                [4000, 6000, 'りんご,みかん,パン。\n三つ ください。'],
                [9000, 12_000, '漢字の今日'],
                [13_000, 13_080, '市場'],
                [13_000, 15_000, '着いた。'],
                [20_000, 21_000, '着いた。']
            ]
        });
    });

    it('reads an SSA file', async () => {
        await expect(read('subtitles.ssa')).resolves.toEqual({
            format: 'ass',
            lines: [
                [1000, 2000, 'おはよう、'],
                [3000, 4000, '行こう。']
            ]
        });
    });

    it('reads a file that does not name its fields', () => {
        expect(parse(events(event('朝だ。')))).toEqual(['朝だ。']);
    });

    it.each([
        ['has no text', 'Dialogue: 0,0:00:01.00'],
        ['has damaged times', event('朝だ。', 'oops')],
        ['has a time without end', event('朝だ。', `1${'0'.repeat(400)}:00:00.00`)]
    ])('leaves out an event that %s', (_, damaged) => {
        expect(parse(events(damaged, event('夜だ。')))).toEqual(['夜だ。']);
    });

    it.each([
        ['a bar outside of karaoke', '朝|夜', '朝|夜'],
        ['a brace that never ends', '朝{夜', '朝夜'],
        ['a soft line break', String.raw`朝\n夜`, '朝 夜'],
        ['a drawing that starts and ends in the text', String.raw`朝{\p1}m 0 0{\p0}夜`, '朝夜'],
        ['the end of a drawing without a number', String.raw`{\p1}m 0 0{\p}夜`, '夜'],
        ['a # that goes on with the kanji', String.raw`{\k10}今日|きょう{\k10}#{\k10}は`, '今日は'],
        ['a color in a syllable', String.raw`{\k10}{\1c&HFF&}漢|かん{\k10}字|じ`, '漢字'],
        ['a color before a reading', String.raw`{\k10}漢{\1c&HFF&}|かん{\k10}字`, '漢字'],
        ['a break after a reading', String.raw`{\k10}漢|かん\N{\k10}次`, '漢\n次'],
        ['spaces between syllables', String.raw`{\k10}Go {\k10}漢|かん {\k10}次`, 'Go 漢 次']
    ])('reads %s', (_, text, plain) => {
        expect(parse(events(event(text)))).toEqual([plain]);
    });

    it('keeps text that is no reading in a style with such a name', () => {
        const named = event('雪の夜').replace('Main', 'Main-ruby');

        expect(parse(events(named, named.replace('雪の夜', 'ゆき')))).toEqual(['雪の夜']);
        // The name of a person.
        expect(parse(events(event('はい').replace('Main', 'Ruby')))).toEqual(['はい']);
    });

    it('tells a pasted one by its first section', () => {
        expect(readSource({ content: events(event('朝だ。')) })).toMatchObject({ format: 'ass' });
        expect(readSource({ content: '[朝] 市場' })).toMatchObject({ format: 'text' });
    });

    it('refuses a file without events', () => {
        expect(() => readSource({ content: '[Script Info]\nTitle: 朝' })).toThrow(
            'source.unreadable'
        );
    });

    it('reads a hostile text in time', () => {
        const start = performance.now();

        for (const text of ['{', '|', ' ', String.raw`{\k1}漢|`, String.raw`{\p1}1 `]) {
            parse(events(event(String.raw`{\k1}朝${text.repeat(50_000)}x`)));
        }
        const spaces = ' '.repeat(200_000);
        for (const place of [
            `[Script Info]\na${spaces}b:c`,
            `[V4+ Styles]\nStyle: a${spaces}b`,
            event(String.raw`{\clip(1${spaces}2)}朝`),
            event('朝').replace(',,朝', `,a${spaces}b,朝`)
        ]) {
            parse(events(place, event('朝')));
            parse(`${place}\n${events(event('朝'))}`);
        }

        expect(performance.now() - start).toBeLessThan(5000);
    });
});
