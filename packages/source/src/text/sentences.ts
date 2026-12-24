/** Marks that end a sentence, together with the marks and the closing brackets right after them. */
const SENTENCE = /[^。！？\n]*(?:[。！？][。！？\p{Pe}\p{Pf}]*)?/gu;

/** A Sentence and its place in the Line, in UTF-16 units as `slice` counts them. */
export interface Sentence {
    readonly start: number;
    readonly text: string;
}

/** Splits a Line after `。！？` and at its line breaks. */
export function splitSentences(line: string): Sentence[] {
    return [...line.matchAll(SENTENCE)]
        .map(({ 0: text, index }) => ({ start: index, text }))
        .filter(({ text }) => text.trim() !== '');
}
