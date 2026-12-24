import type { SourceFormat } from '@michigo/core/schemas';

import { dropAozoraFrame, dropAozoraNotation } from './aozora';
import type { Line } from './line';

/** One change to the Lines of a Source. A new cleanup behavior is one more of these in `rules`. */
export interface CleanupRule {
    /** The formats it applies to. Without them, all. */
    readonly formats?: readonly SourceFormat[];
    apply(lines: readonly Line[]): readonly Line[];
}

/** JIS X 0201 keeps the punctuation ｡｢｣､･ with the half-width katakana. */
const HALF_WIDTH = /[\uFF61-\uFF9F]+/gu;

/** The tokenizer knows no half-width katakana. */
export const widenKatakana: CleanupRule = {
    apply: lines =>
        lines.map(line => ({
            ...line,
            text: line.text.replaceAll(HALF_WIDTH, run =>
                run
                    .normalize('NFKC')
                    // A sound mark that no katakana takes would combine with the character before it.
                    .replaceAll('\u3099', '゛')
                    .replaceAll('\u309A', '゜')
            )
        }))
};

const dropBlankLines: CleanupRule = {
    apply: lines => lines.filter(({ text }) => text.trim() !== '')
};

const SUBTITLES: readonly SourceFormat[] = ['srt', 'vtt', 'ass'];
const TIMED: readonly SourceFormat[] = [...SUBTITLES, 'lrc'];

/**
 * A block that repeats the one before and touches it in time is the same text on the screen. After a
 * gap someone says it again.
 */
export const joinRepeats: CleanupRule = {
    formats: ['srt', 'vtt'],
    apply(lines) {
        const joined: Line[] = [];

        for (const line of lines.filter(({ text }) => text.trim() !== '')) {
            const last = joined.at(-1);

            if (last?.text.trim() === line.text.trim() && touch(last, line)) {
                joined[joined.length - 1] = {
                    ...last,
                    end: Math.max(last.end ?? 0, line.end ?? 0)
                };
            } else {
                joined.push(line);
            }
        }

        return joined;
    }
};

const touch = (one: Line, other: Line) =>
    one.start !== undefined &&
    one.end !== undefined &&
    other.start !== undefined &&
    other.end !== undefined &&
    other.start <= one.end &&
    one.start <= other.end;

const replace = (pattern: RegExp, by: string, formats?: readonly SourceFormat[]): CleanupRule => ({
    ...(formats && { formats }),
    apply: lines => lines.map(line => ({ ...line, text: line.text.replaceAll(pattern, by) }))
});

/** Streams put them around a row for the browser. They would hide a label from its rule. */
const dropDirections = replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, '', SUBTITLES);

/** The words of a song are text, its marks are not: ♪～ 歌詞 ～♪. The ～ of a long vowel stays. */
export const dropMusicMarks = replace(/(?:(?<=^|\s)[～〜]+)?[♩♪♫♬][～〜♩♪♫♬]*/gmu, ' ', TIMED);

/** Who speaks, or a sound: （田中） and （雷鳴）, also after the hyphen of a second speaker. */
export const dropLabels = replace(
    /^([^\S\n]*(?:[-－‐][^\S\n]*)?)(?:（[^（）]*(?:（[^（）]*）[^（）]*)*）[^\S\n]*)+/gmu,
    '$1',
    SUBTITLES
);

/** The reading of the author after kanji: 咆哮(ほうこう). */
export const dropReadings = replace(
    /(?<=[\p{Script=Han}〆ヶ])[（(][ \u3000]*[\p{Script=Hiragana}\p{Script=Katakana}ー・][\p{Script=Hiragana}\p{Script=Katakana}ー・ \u3000]*[）)]/gu,
    ''
);

/** What the other rules leave of a row: spaces, or the hyphen of a speaker. */
const tidyRows: CleanupRule = {
    formats: TIMED,
    apply: lines =>
        lines.map(line => ({
            ...line,
            text: line.text
                .split('\n')
                .map(row => row.trim())
                .filter(row => !/^[-－‐]?$/u.test(row))
                .join('\n')
        }))
};

/** In the order they run. */
const rules: readonly CleanupRule[] = [
    dropAozoraFrame,
    dropAozoraNotation,
    dropDirections,
    // Before the labels go: two people can say the same.
    joinRepeats,
    widenKatakana,
    // Before the labels, which it can stand in front of.
    dropMusicMarks,
    dropLabels,
    dropReadings,
    tidyRows,
    dropBlankLines
];

export function cleanUp(
    lines: readonly Line[],
    format: SourceFormat,
    ordered: readonly CleanupRule[] = rules
): readonly Line[] {
    return ordered
        .filter(({ formats }) => formats?.includes(format) ?? true)
        .reduce((current, rule) => rule.apply(current), lines);
}
