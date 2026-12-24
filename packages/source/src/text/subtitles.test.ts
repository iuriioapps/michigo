import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { readSource } from './read';
import { srt, webVtt } from './subtitles';

const read = async (fileName: string) =>
    readSource({
        content: await readFile(path.join(import.meta.dirname, 'fixtures', fileName)),
        fileName
    });

const line = (start: number, end: number, text: string) =>
    expect.objectContaining({ start, end, text });

describe('SRT', () => {
    it.each(['subtitles.srt', 'subtitles.utf-16le.srt'])('reads %s', async fileName => {
        const { format, lines } = await read(fileName);

        expect(format).toBe('srt');
        expect(lines).toEqual([
            line(0, 2000, 'いらっしゃいませ。'),
            line(3000, 5500, 'おはようございます。\n今日は寒いですね。'),
            line(6000, 8000, '- りんごは？\n- 三つください。'),
            line(8500, 10_000, '遠くで犬の咆哮が聞こえた。'),
            line(12_000, 14_000, '夜の海へ'),
            line(15_000, 17_000, '待って。'),
            line(20_000, 21_000, '待って。')
        ]);
    });

    it('reads a pasted one', () => {
        const pasted = '1\n00:00:01,000 --> 00:00:02,000\n朝だ。';

        expect(readSource({ content: pasted })).toMatchObject({ format: 'srt' });
        expect(readSource({ content: '10:30 --> 11:00 朝食\n市場へ行く' })).toMatchObject({
            format: 'text'
        });
        expect(readSource({ content: '1\n朝だ。\n10:30 --> 11:00' })).toMatchObject({
            format: 'text'
        });
    });

    it.each([
        ['a blank line in a text', '1\n0:0:1,0 --> 0:0:2,0\n朝\n\n昼', ['朝\n\n昼']],
        [
            'no blank line between',
            '1\n0:0:1,0 --> 0:0:2,0\n朝\n2\n0:0:3,0 --> 0:0:4,0\n昼',
            ['朝', '昼']
        ],
        ['no counters', '0:0:1.0 --> 0:0:2.0\n朝\n\n0:0:3.0 --> 0:0:4.0\n昼', ['朝\n', '昼']],
        ['a place on the screen', '0:0:1,0 --> 0:0:2,0 X1:1 X2:2\n朝', ['朝']],
        ['no milliseconds', '0:0:1 --> 0:0:2\n朝', ['朝']],
        [
            'damaged times',
            '0:0:1,0 --> 0:0:2,0\n朝\n2\n0:0:3,0 --> oops\n昼\n3\n0:0:5,0 --> 0:0:6,0\n夜',
            ['朝', '夜']
        ],
        [
            'line breaks and tags',
            '0:0:1,0 --> 0:0:2,0\n<font color="red">朝<br/>昼</FONT> <3',
            ['朝\n昼 <3']
        ]
    ])('reads a file with %s', (_, text, texts) => {
        expect(srt.parse(text).map(block => block.text)).toEqual(texts);
    });

    it.each([
        ['00: 00: 01, 500 --> 00: 00: 02, 000', [1500, 2000]],
        ['0:0:1.900000 --> 0:0:2.5', [1900, 2500]],
        ['1:1:1,000 --> -1:0:0,000', [3_661_000, 0]]
    ])('reads the times %s', (times, [start, end]) => {
        expect(srt.parse(`${times}\n朝`)).toEqual([{ start, end, text: '朝' }]);
    });

    it('reads a file with doubled line ends', () => {
        const content = '1\n0:0:1,0 --> 0:0:2,0\n朝\n\n2\n0:0:3,0 --> 0:0:4,0\n昼\n';

        expect(
            readSource({ content: content.replaceAll('\n', '\r\r\n'), fileName: 'a.srt' }).lines
        ).toMatchObject([{ text: '朝' }, { text: '昼' }]);
    });

    it('refuses an empty file as one without Japanese', () => {
        expect(() => readSource({ content: ' \n', fileName: 'a.srt' })).toThrow(
            'source.noJapanese'
        );
    });

    it('refuses a file that holds no block', () => {
        expect(() => readSource({ content: 'おはよう', fileName: 'a.srt' })).toThrow(
            'source.unreadable'
        );
    });
});

describe('WebVTT', () => {
    it('reads a file with everything that is no text', async () => {
        const { format, lines } = await read('captions.vtt');

        expect(format).toBe('vtt');
        expect(lines).toEqual([
            line(1000, 3000, 'いらっしゃいませ。'),
            line(4000, 7000, '林檎を三つ。\nパン&ミルクも。')
        ]);
    });

    it('is told by its first line', () => {
        expect(webVtt.accepts('\nWEBVTT\n')).toBe(true);
        expect(webVtt.accepts('WEBVTTとは')).toBe(false);
    });

    it.each([
        ['&lt;i&gt;', '<i>'],
        ['&#x3042;&#12356;', 'あい'],
        ['&#x110000;&#0;&copy;', '&#x110000;&#0;&copy;'],
        ['&#xD800;', '\uFFFD'],
        ['&quot;朝&apos;', '"朝\''],
        [' \n朝\n \n昼', ' \n朝\n \n昼'],
        ['&lrm;朝&nbsp;昼', '朝\u00A0昼'],
        ['<ruby>朝<rt.a>あさ</ruby>だ', '朝だ'],
        ['<ruby>朝<rt><b>あさ</b></rt></ruby>だ', '朝だ']
    ])('reads %s as %s', (text, plain) => {
        expect(webVtt.parse(`WEBVTT\n\n00:01.000 --> 00:02.000\n${text}`)).toMatchObject([
            { text: plain }
        ]);
    });
});

it('reads a hostile text in time', () => {
    const start = performance.now();

    for (const piece of [
        ' ',
        '\u3000',
        '～',
        '（',
        '（（あ）',
        '<',
        '<rt>',
        '{',
        '\n',
        '漢（あ',
        '-',
        '&#',
        '<br '
    ]) {
        srt.parse(`0:0:1,0 --> 0:0:2,0\n${piece.repeat(100_000)}`);
        readSource({ content: `WEBVTT\n\n0:1.0 --> 0:2.0\nあ\n${piece.repeat(100_000)}` });
    }

    expect(performance.now() - start).toBeLessThan(5000);
});
