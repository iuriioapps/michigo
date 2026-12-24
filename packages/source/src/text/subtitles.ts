import type { Importer } from './importers';
import type { Line } from './line';

// WebVTT can leave out the hours. SRT has a comma before the milliseconds, or a period. A tool that
// moves the times can write a negative number, and another one spaces.
const CLOCK = String.raw`(?:(-?\d{1,6}):\s*)?(-?\d{1,6}):\s*(-?\d{1,6})(?:\s*[,.]\s*(-?\d{1,9}))?`;
const TIMING = new RegExp(String.raw`^\s*${CLOCK}\s*-->\s*${CLOCK}`, 'u');
/** Starts a block, although its times can be damaged. */
const BLOCK = /^\s*-?\d[\d:;,.\s-]*-->/u;
/** The times of a timetable have no milliseconds. */
const PRECISE = /^[^,.>]*[,.]\s*-?\d/u;
const COUNTER = /^\s*\d+\s*$/u;
const READING = /<rt(?:[.\s][^<>]*)?>[\s\S]*?(?:<\/rt>|(?=<\/ruby>)|$)/giu;
// A tag, or the time of a word. A lone `<`, as in <3, is text.
const TAG = /<\/?[a-z][^<>]*>|<\d[\d:.]*>/giu;
// The position {\an8}, and what players hide too.
const BRACES = /\{[^{}]*\}/gu;
const REFERENCE = /&(?:#(\d{1,7})|#x([\da-f]{1,6})|(amp|lt|gt|quot|apos|nbsp|lrm|rlm));/giu;
const CHARACTERS: Readonly<Record<string, string>> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: '\u00A0',
    lrm: '',
    rlm: ''
};

type Times = Required<Pick<Line, 'start' | 'end'>>;

function timesIn(line: string): Times | undefined {
    const found = TIMING.exec(line);

    return found === null
        ? undefined
        : { start: milliseconds(found.slice(1, 5)), end: milliseconds(found.slice(5, 9)) };
}

function milliseconds([hours = '0', minutes, seconds, fraction = '0']: string[]): number {
    const rest = Number(fraction.replace(/\d/u, '0.$&'));

    return Math.max(
        0,
        ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000 +
            Math.round(rest * 1000)
    );
}

/** The blocks of a file, without their markup. One whose times are damaged is left out. */
function blocksIn(lines: readonly string[]): Line[] {
    const blocks: { times: Times | undefined; text: string[] }[] = [];

    for (const line of lines) {
        const last = blocks.at(-1)?.text;

        if (!BLOCK.test(line)) {
            last?.push(line);
            continue;
        }
        // The row above the times counts the blocks. Doubled line ends put a blank one between.
        const at = last?.findLastIndex(row => row.trim() !== '') ?? -1;

        if (COUNTER.test(last?.[at] ?? '')) {
            last?.splice(at);
        }
        blocks.push({ times: timesIn(line), text: [] });
    }

    return blocks.flatMap(({ times, text }) =>
        times === undefined
            ? []
            : [
                  {
                      ...times,
                      text: text
                          .join('\n')
                          .replaceAll(/<br\s*\/?>/giu, '\n')
                          .replaceAll(READING, '')
                          .replaceAll(TAG, '')
                          .replaceAll(BRACES, '')
                  }
              ]
    );
}

export const srt: Importer = {
    id: 'srt',
    extensions: ['.srt'],
    accepts(text) {
        const [first = '', second = ''] = text.trimStart().split('\n', 2);

        const times = COUNTER.test(first) ? second : first;

        return PRECISE.test(times) && timesIn(times) !== undefined;
    },
    // Not split at blank lines: a text can hold one, and the one between two blocks can be missing.
    parse: text => blocksIn(text.split('\n'))
};

export const webVtt: Importer = {
    id: 'vtt',
    extensions: ['.vtt'],
    accepts: text => /^\s*WEBVTT(?:\s|$)/u.test(text),
    parse: text =>
        text
            // Automatic captions have rows of one space inside a block.
            .split(/\n\n+/u)
            // A comment can hold a block that was taken out. Styles, regions and the header have no times.
            .filter(block => !/^\s*NOTE(?:\s|$)/u.test(block))
            .flatMap(block => blocksIn(block.split('\n')))
            // Last, because &lt;i&gt; is text and not a tag.
            .map(line => ({ ...line, text: line.text.replaceAll(REFERENCE, character) }))
};

function character(
    reference: string,
    decimal: string | undefined,
    hex: string | undefined,
    name: string | undefined
): string {
    if (name !== undefined) {
        return CHARACTERS[name.toLowerCase()] ?? reference;
    }
    const code = decimal === undefined ? Number.parseInt(hex ?? '', 16) : Number(decimal);

    return code > 0 && code <= 0x10_ff_ff ? String.fromCodePoint(code).toWellFormed() : reference;
}
