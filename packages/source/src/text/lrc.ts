import type { Importer } from './importers';
import type { Line } from './line';

const TIME = String.raw`(\d{1,6}):(\d{1,2})(?:[.:](\d{1,9}))?`;
/** The times a line starts with. A line that is sung again has several. */
const TIMES = new RegExp(String.raw`^(?:\s*\[${TIME}\])+`, 'u');
/** One time, also of a word: <00:01.50> and [00:01.50]. */
const ONE_TIME = new RegExp(String.raw`\[${TIME}\]|<${TIME}>`, 'gu');
/** [ti:朝], [artist:…] and the names that programs add. */
const TAG = /^\s*\[(?:#|[a-z]\w*)\s*:.*\]\s*$/iu;
/** Who sings, in the files of Walaoke. */
const SINGER = /^\s*[MFD]\s*[:：]/u;

export const lrc: Importer = {
    id: 'lrc',
    extensions: ['.lrc'],
    accepts(text) {
        const [first = ''] = text.trimStart().split('\n', 1);

        // Not the times of a chat, which have no fraction.
        return (
            /^\[\d+:\d\d\.\d+\]/u.test(first) ||
            // A note in brackets looks like a tag too.
            (TAG.test(first) && /^\s*\[\d+:\d\d/mu.test(text))
        );
    },
    parse(text) {
        const lines: { at: number; line: Line }[] = [];

        for (const row of text.split('\n')) {
            const times = TIMES.exec(row)?.[0] ?? '';

            if (TAG.test(row)) {
                continue;
            }
            const sung = row.slice(times.length).replaceAll(ONE_TIME, '').replace(SINGER, '');
            const starts = [...times.matchAll(ONE_TIME)].map(milliseconds);

            for (const start of starts) {
                lines.push({ at: start, line: { text: sung, start } });
            }
            if (starts.length === 0) {
                // It stays after the line it stands under.
                lines.push({ at: lines.at(-1)?.at ?? 0, line: { text: sung } });
            }
        }

        return lines.toSorted((one, other) => one.at - other.at).map(({ line }) => line);
    }
};

/** shortcut: without the [offset:] of the file, until something plays the times. */
function milliseconds([, minutes, seconds, fraction = '0']: RegExpExecArray): number {
    return (
        (Number(minutes) * 60 + Number(seconds)) * 1000 + Math.round(Number(`0.${fraction}`) * 1000)
    );
}
