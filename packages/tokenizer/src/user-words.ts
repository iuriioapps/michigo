import { JAPANESE } from '@michigo/core/schemas';

/** The learner's own words, by their first character. */
export type UserWords = ReadonlyMap<string, readonly string[]>;

export interface Match {
    readonly start: number;
    readonly end: number;
}

export function indexUserWords(words: readonly string[]): UserWords {
    return Map.groupBy(
        [...new Set(words)].filter(word => JAPANESE.test(word)),
        word => word.charAt(0)
    );
}

/**
 * Finds the words of the learner in a phrase, in order. The longest one wins where they overlap,
 * and the first of two that are equally long. Lindera has a user dictionary, but it goes by cost, so
 * two short words beat one long word that holds both.
 */
export function findUserWords(phrase: string, words: UserWords): Match[] {
    const all: Match[] = [];

    if (words.size > 0) {
        for (let start = 0; start < phrase.length; start += 1) {
            for (const word of words.get(phrase.charAt(start)) ?? []) {
                if (phrase.startsWith(word, start)) {
                    all.push({ start, end: start + word.length });
                }
            }
        }
    }
    const found: Match[] = [];
    const taken = new Uint8Array(phrase.length);

    for (const match of all.toSorted((a, b) => b.end - b.start - (a.end - a.start))) {
        // The longest come first, so one that overlaps this match covers its first or its last character.
        if (taken[match.start] === 0 && taken[match.end - 1] === 0) {
            taken.fill(1, match.start, match.end);
            found.push(match);
        }
    }

    return found.toSorted((a, b) => a.start - b.start);
}
