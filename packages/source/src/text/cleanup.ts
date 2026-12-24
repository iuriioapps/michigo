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

/** In the order they run. */
const rules: readonly CleanupRule[] = [
    dropAozoraFrame,
    dropAozoraNotation,
    widenKatakana,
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
