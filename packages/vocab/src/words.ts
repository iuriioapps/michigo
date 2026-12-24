/** Keeps the Word Bank. `@michigo/storage` implements it. */
export interface WordStore {
    /** Marks words Known or not Known. A word that is already gone stays gone, and that is no error. */
    setKnown(input: { readonly ids: readonly number[]; readonly known: boolean }): Promise<void>;
    /** The text of each Compound and promoted piece, which the tokenizer looks for. */
    userWords(): Promise<string[]>;
}
