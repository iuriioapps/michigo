/** Where the worker is with `michigo.db`. */
export type StorageState =
    | { readonly state: 'opening' }
    | { readonly state: 'migrating'; readonly percent: number }
    | { readonly state: 'ready' }
    /** `code` is a Michigo error code, such as `storage.inUse`. */
    | { readonly state: 'failed'; readonly code: string };

/** A message of oRPC, which carries the calls and their answers. */
interface CallMessage {
    readonly kind: 'call';
    readonly data: unknown;
}

/** What the main process sends to the storage worker. */
export type ToWorker = CallMessage | { readonly kind: 'close' };

/** What the storage worker sends back. */
export type FromWorker =
    | CallMessage
    | { readonly kind: 'state'; readonly state: StorageState }
    | { readonly kind: 'log'; readonly line: string };
