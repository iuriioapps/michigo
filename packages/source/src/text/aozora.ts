import type { CleanupRule } from './cleanup';
import type { Line } from './line';

// ※［＃「さんずい＋闊」、U+6FF6、154-9］ stands for a character that Shift_JIS does not have.
const MISSING_CHARACTER = /※［＃[^［］]*］/gu;
const UNUSABLE = /[\p{Cc}\p{Cs}]/u;
const CODE_POINT = /U\+([0-9A-F]{4,5})(?![0-9A-F])/iu;
// One can quote a text that has brackets itself.
const ANNOTATION = /［＃(?:[^［］]|［[^［］]*］)*］/gu;
// The bar marks where the base starts.
const RUBY_WITH_BAR = /｜([^｜《》。、！？「」\u3000]+)《[^《》]*》/gu;
// Without one the base is kanji. Subtitles quote with the same brackets, and a title in them after
// kanji, 雑誌《文芸》, has kanji itself, and speech, 彼《おはよう！》, a mark.
const RUBY = /(?<=[\p{Script=Han}〆ヶ※][\u{E0100}-\u{E01EF}]?)《[^《》\p{Script=Han}\p{P}]+》/gu;

const SYMBOLS = '【テキスト中に現れる記号について】';
const RULE = /^[-－]{10,}$/u;
const COLOPHON = /^\s*底本[：:]/u;
const CREDIT = /^\s*(?:入力|校正)[：:]/u;
const TITLE_MAX_LINES = 6;
// An indented paragraph, or the end of a sentence.
const PROSE = /^\u3000|[。」！？]\s*$/u;

/** Removes the notes and the readings of Aozora Bunko, which plain texts from elsewhere use too. */
export const dropAozoraNotation: CleanupRule = {
    formats: ['text'],
    apply: lines =>
        lines.map(line => ({
            ...line,
            text: line.text
                // First, because an annotation can hold one.
                .replaceAll(MISSING_CHARACTER, character)
                .replaceAll(ANNOTATION, '')
                .replaceAll(RUBY_WITH_BAR, '$1')
                .replaceAll(RUBY, '')
        }))
};

function character(note: string): string {
    const code = Number.parseInt(CODE_POINT.exec(note)?.[1] ?? '', 16);

    const found = Number.isNaN(code) ? '※' : String.fromCodePoint(code);

    return UNUSABLE.test(found) ? '※' : found;
}

/**
 * Keeps only the work of an Aozora Bunko file: no title and author, no table of symbols and no
 * colophon. It needs the blank Lines, which end the title. A text that only looks like such a file
 * stays whole.
 */
export const dropAozoraFrame: CleanupRule = {
    formats: ['text'],
    apply(lines) {
        const symbols = lines.findIndex(
            ({ text }, at) => text.trim() === SYMBOLS && RULE.test(lines[at - 1]?.text.trim() ?? '')
        );
        const colophon = lines.findLastIndex(
            ({ text }, at) =>
                COLOPHON.test(text) &&
                (text.includes('「') || lines.slice(at + 1).some(line => CREDIT.test(line.text)))
        );

        if (symbols === -1 && colophon === -1) {
            return lines;
        }
        const end = colophon === -1 ? lines.length : colophon;
        const work = lines.slice(
            symbols === -1 ? endOfTitle(lines) : endOfTable(lines, symbols),
            end
        );

        return work.some(({ text }) => text.trim() !== '') ? work : lines;
    }
};

const endOfTable = (lines: readonly Line[], symbols: number) =>
    lines.findIndex(({ text }, at) => at > symbols && RULE.test(text.trim())) + 1;

/** The first block, when it reads as a title and an author. */
function endOfTitle(lines: readonly Line[]): number {
    const start = lines.findIndex(({ text }) => text.trim() !== '');
    const end = lines.findIndex(({ text }, at) => at > start && text.trim() === '');

    return end - start <= TITLE_MAX_LINES &&
        !lines.slice(start, end).some(({ text }) => PROSE.test(text))
        ? end + 1
        : 0;
}
