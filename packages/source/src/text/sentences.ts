/** Marks that end a sentence, together with the marks and the closing brackets right after them. */
const SENTENCE = /[^。！？\n]*(?:[。！？][。！？\p{Pe}\p{Pf}]*)?/gu;

export interface Sentence {
    /** Its place in the Line, in UTF-16 units as `slice` counts them. */
    readonly offset: number;
    readonly text: string;
}

/** Splits a Line after `。！？` and at its line breaks. */
export function splitSentences(line: string): Sentence[] {
    return [...line.matchAll(SENTENCE)]
        .map(({ 0: text, index }) => ({ offset: index, text }))
        .filter(({ text }) => text.trim() !== '');
}
