import type { Token } from './dictionary';

/** What the main process sends to the tokenizer process. */
export interface ToTokenizer {
    readonly id: number;
    readonly actionId: string | undefined;
    readonly texts: readonly string[];
}

/** What the tokenizer process sends back. */
export type FromTokenizer =
    | { readonly kind: 'log'; readonly line: string }
    | { readonly kind: 'result'; readonly id: number; readonly tokens: readonly Token[][] }
    | { readonly kind: 'failed'; readonly id: number; readonly code: string };
