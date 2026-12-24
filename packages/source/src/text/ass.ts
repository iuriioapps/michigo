import { type ParsedASS, parse } from 'ass-compiler';

import type { Importer } from './importers';
import type { Line } from './line';

type AssEvent = ParsedASS['events']['dialogue'][number];

const EVENTS = /^[^\S\n]*\[Events\].*$/imu;
// What players assume when a file does not say it. SSA has the same places.
const FORMAT = 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text';
// Aegisub writes the readings of a karaoke line as events in a style named "Main-furigana".
// The short names count only at the end, because Ruby is also the name of a person.
const READING_STYLE = /furigana|ふりがな|フリガナ|^ルビ$|[-_ ](?:furi|ruby|rubi|ルビ)$/iu;
const KANA = /^[\p{Script=Hiragana}\p{Script=Katakana}ー・\s]*$/u;
// {\k10}漢|かん{\k10}字|じ, where a # goes on with the kanji before it.
const READING = /\s*[|｜].*?(\s*)(?=\\N|$)/gu;
const CONTINUED = /^[#＃]$/u;

export const ass: Importer = {
    id: 'ass',
    extensions: ['.ass', '.ssa'],
    accepts: text => /^\s*\[(?:Script Info|V4\+? Styles|Events)\]/iu.test(text),
    parse(text) {
        return joinCopies(
            parse(tame(text).replace(EVENTS, `$&\n${FORMAT}`))
                .events.dialogue.flatMap(lineOf)
                .toSorted((one, other) => one.start - other.start)
        );
    }
};

/**
 * The same text on several layers draws an outline, and one event after the other moves a sign. Both
 * are one text on the screen. Other text can stand between them. Needs the Lines in their order in time.
 */
function joinCopies(lines: readonly Required<Line>[]): Line[] {
    const joined: Required<Line>[] = [];
    const places = new Map<string, number>();

    for (const line of lines) {
        const place = places.get(line.text.trim()) ?? -1;
        const last = joined[place];

        if (last !== undefined && line.start <= last.end) {
            joined[place] = { ...last, end: Math.max(last.end, line.end) };
        } else {
            places.set(line.text.trim(), joined.length);
            joined.push(line);
        }
    }

    return joined;
}

/**
 * The parser looks for the end of each brace and of each run of spaces again from every place in it.
 * That takes minutes for many braces that never end, or for one long run. A `\p` without a number
 * ends a drawing, which the parser does not know.
 */
const tame = (text: string) =>
    text
        .replaceAll(/[^\S\n]{2,}/gu, ' ')
        .replaceAll(/\\p(?=[\\}])/gu, String.raw`\p0`)
        .split('\n')
        .map(line => {
            const closed = line.lastIndexOf('}') + 1;

            return line.slice(0, closed) + line.slice(closed).replaceAll('{', '');
        })
        .join('\n');

function lineOf(event: Partial<AssEvent>): Required<Line>[] {
    const { Start = Number.NaN, End = Number.NaN, Style = '', Text } = event;

    const [start, end] = [milliseconds(Start), milliseconds(End)];

    // A damaged event is left out.
    if (Text === undefined || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) {
        return [];
    }
    const text = textOf(Text.parsed);

    return READING_STYLE.test(Style) && KANA.test(text) ? [] : [{ start, end, text }];
}

const milliseconds = (seconds: number) => Math.max(0, Math.round(seconds * 1000));

function textOf(fragments: AssEvent['Text']['parsed']): string {
    let drawing = false;
    // The text before the first syllable, and then each syllable. Other tags can cut one in parts.
    const syllables = [''];

    for (const { tags, text } of fragments) {
        // The parser forgets it at the next tag.
        drawing = tags.reduce((on, { p }) => (p === undefined ? on : p > 0), drawing);

        if (tags.some(tag => Object.keys(tag).some(name => /^k[fot]?$/iu.test(name)))) {
            syllables.push('');
        }
        syllables.push((syllables.pop() ?? '') + (drawing ? '' : text));
    }

    return syllables
        .map((syllable, index) => {
            const written = index === 0 ? syllable : syllable.replaceAll(READING, '$1');

            return index > 0 && CONTINUED.test(written.trim()) ? '' : written;
        })
        .join('')
        .replaceAll(String.raw`\N`, '\n')
        .replaceAll(/\\[nh]/gu, ' ');
}
