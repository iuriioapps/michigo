import type { Source, SourceText } from '@michigo/core/schemas';

import type { ReadSource, SourceInput } from './text/read';

/** One word of a Source in one Spelling, or one text that nothing knows. */
export type SourceWord =
    | {
          readonly kind: 'lexeme';
          /** With `lexemeReading`, the key of the word. */
          readonly lexeme: string;
          readonly lexemeReading: string;
          readonly spelling: string;
          readonly spellingReading: string;
          /** The levels of UniDic, joined: 名詞-普通名詞-一般. */
          readonly partOfSpeech: string;
      }
    /** A Compound or a promoted piece, which its text finds. */
    | { readonly kind: 'userWord'; readonly text: string }
    /** `joined` means that the katakana join made it, which mostly finds names. */
    | { readonly kind: 'unrecognized'; readonly text: string; readonly joined: boolean };

/** The words of a Source. Numbers, because a novel has some 500,000 occurrences to copy between threads. */
export interface SourceWords {
    /** Each one once. */
    readonly words: readonly SourceWord[];
    /**
     * Four numbers for each occurrence: the Sentence, counted over the whole Source, the offset and
     * the length in it, and the place of the word in `words`.
     */
    readonly occurrences: Int32Array;
}

/** A Source that has been read and is not saved yet. */
export interface NewSource extends ReadSource, SourceWords {
    readonly projectId: string;
    readonly title: string;
    readonly input: SourceInput;
}

/** Keeps the Sources with their text. `@michigo/storage` implements it. */
export interface SourceStore {
    /** Saves the whole Source or nothing of it. A word that the Word Bank has stays as it is. */
    create(source: NewSource): Promise<Source>;
    /** The Sources of a Project, oldest first. */
    list(projectId: string): Promise<Source[]>;
    /** A Source with its text. Fails with `source.notFound`. */
    read(id: string): Promise<SourceText>;
}
