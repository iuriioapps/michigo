import type {
    EditWordInput,
    FilterValues,
    PromoteInput,
    Word,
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
     * Makes an Unrecognized piece a word, and gives its id. Each Source that has the piece is outdated
     * then, and counts the word once it is read again. A piece that is a word already stays as it is.
     */
    promote(input: PromoteInput): Promise<number>;
    /** One word. Fails with `word.notFound`, because the learner can delete it at any time. */
    get(id: number): Promise<Word>;
    /** A window of the words of a Scope. One that is gone has none, and fails like its Coverage for `gap`. */
    list(query: WordQuery): Promise<WordPage>;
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
