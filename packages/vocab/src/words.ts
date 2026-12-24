import type { SourceWord } from '@michigo/core';
import type {
    EditWordInput,
    FilterValues,
    MakeWordInput,
    Word,
    WordBankCount,
    WordPage,
    WordExport,
    WordQuery,
    WordSelection,
    WordView
} from '@michigo/core/schemas';

/** The words that only the learner made. */
export interface UserWords {
    readonly texts: readonly string[];
    /** Changes with them. A Source keeps the one that it was read with. */
    readonly revision: number;
}

/** Keeps the Word Bank. `@michigo/storage` implements it. */
export interface WordStore {
    /** Marks words Known or not Known. A word that is already gone stays gone, and that is no error. */
    setKnown(input: { readonly ids: readonly number[]; readonly known: boolean }): Promise<void>;
    /**
     * Deletes words with all that the learner knows of them. Each Source that has one is counted again
     * as if the word was never there, which goes on after this call. Gives how many Sources that are at most.
     */
    delete(ids: readonly number[]): Promise<number>;
    /** The Sources that still count a deleted word, at most. 0 when all are done. Fails when that work did. */
    deletedLeft(): Promise<number>;
    /** Changes what the learner says about a word. Fails with `word.notFound` when it is gone. */
    edit(input: EditWordInput): Promise<void>;
    /**
     * Makes a text one word, and gives its id. Each Source that has the text is outdated then, and
     * counts the word once it is read again. A text that is such a word already stays as it is.
     */
    make(input: MakeWordInput): Promise<number>;
    /**
     * Adds words that the learner chose, and gives how many of them are new. They stay when the last
     * Source that has them goes. An Unrecognized one is promoted.
     */
    add(words: readonly SourceWord[]): Promise<number>;
    /** One word. Fails with `word.notFound`, because the learner can delete it at any time. */
    get(id: number): Promise<Word>;
    /** A window of the words of a Scope. One that is gone has none, and fails like its Coverage for `gap`. */
    list(query: WordQuery): Promise<WordPage>;
    /** How many words the Word Bank has, and how many of them are Known. */
    count(): Promise<WordBankCount>;
    /** The text of a CSV file with all words of a view, and how many they are. */
    exportCsv(view: WordExport): Promise<{ csv: string; count: number }>;
    /**
     * The values that the learner can choose in each filter. The counts of one filter go by everything
     * else in the view, so they say how many words match with that value.
     */
    filterValues(view: WordView): Promise<FilterValues>;
    /** The ids of the selected words that the action changes. An Unrecognized piece is none. */
    select(selection: WordSelection): Promise<number[]>;
    /** The ids of the Known words of a Source. */
    knownIn(sourceId: string): Promise<number[]>;
    /** The text of each Compound and promoted piece, which the tokenizer looks for. */
    userWords(): Promise<UserWords>;
}
