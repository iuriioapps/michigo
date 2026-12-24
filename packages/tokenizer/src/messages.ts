/** What the main process sends to the tokenizer process. */
export type ToTokenizer =
    | {
          readonly kind: 'tokenize';
          readonly id: number;
          readonly actionId: string | undefined;
          readonly texts: readonly string[];
      }
    | {
          readonly kind: 'run';
          readonly id: number;
          readonly actionId: string | undefined;
          readonly input: unknown;
      }
    | { readonly kind: 'userWords'; readonly words: readonly string[] };

/** What the tokenizer process sends back. */
export type FromTokenizer =
    | { readonly kind: 'log'; readonly line: string }
    | { readonly kind: 'result'; readonly id: number; readonly value: unknown }
    | { readonly kind: 'failed'; readonly id: number; readonly code: string };
