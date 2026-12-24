import { MAKE_WORD_MAX_LENGTH, type Word, kanaOf } from '@michigo/core/schemas';

import type { StoredBlock, StoredToken } from './stored-text';

/** A run of words that the learner can make one word. */
export interface Run {
    readonly text: string;
    readonly parts: readonly StoredToken[];
}

const KANA = /^[ぁ-ゖァ-ヺー]*$/u;

/** The run between two positions, unless it leaves its phrase: a phrase ends at a space or with its Sentence. */
export function runOf(
    blocks: readonly StoredBlock[],
    { anchor, focus }: { anchor: number; focus: number }
): Run | undefined {
    const from = Math.min(anchor, focus);
    const to = Math.max(anchor, focus);
    let start = 0;
    const found: { sentence: string; token: StoredToken }[] = [];

    for (const { id, tokens } of blocks.flatMap(({ sentences }) => sentences)) {
        // A long Sentence stands in several parts, whose ids differ only in the last number.
        const sentence = id.slice(0, id.lastIndexOf('-'));

        for (const token of tokens.slice(Math.max(0, from - start), Math.max(0, to + 1 - start))) {
            found.push({ sentence, token });
        }
        start += tokens.length;
        if (start > to) {
            break;
        }
    }
    const text = found.map(({ token }) => token.text).join('');
    const parts = found.flatMap(({ token }) => (token.wordId === null ? [] : [token]));

    return parts.length < 2 ||
        found.some(({ sentence }) => sentence !== found[0]?.sentence) ||
        /\s/u.test(text) ||
        text.length > MAKE_WORD_MAX_LENGTH
        ? undefined
        : { text, parts };
}

/** These change inside the kanji: 来る is くる, 来た きた and 来ない こない. */
const IRREGULAR = /[来為]る$/u;

/**
 * The reading of a word as the text writes it: 倒し for たおす is たおし. Undefined when the letters do
 * not tell, so the learner writes it.
 */
export function readingIn(
    text: string,
    spelling: Word['spellings'][number] | undefined
): string | undefined {
    if (KANA.test(text)) {
        return text;
    }
    if (spelling === undefined || (text !== spelling.text && IRREGULAR.test(spelling.text))) {
        return undefined;
    }
    const kana = kanaOf(spelling);
    let same = 0;

    while (same < text.length && text[same] === spelling.text[same]) {
        same += 1;
    }
    const ending = text.slice(same);
    const dictionaryEnding = spelling.text.slice(same);

    return kana !== '' && same > 0 && KANA.test(ending) && kana.endsWith(dictionaryEnding)
        ? kana.slice(0, kana.length - dictionaryEnding.length) + ending
        : undefined;
}
