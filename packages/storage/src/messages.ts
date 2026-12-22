/** Where the worker is with `michigo.db`. */
export type StorageState =
    | { readonly state: 'opening' }
    | { readonly state: 'migrating'; readonly percent: number }
    | { readonly state: 'ready' }
    /** `code` is a Michigo error code, such as `storage.inUse`. */
    | { readonly state: 'failed'; readonly code: string };

/** What the main process sends to the storage worker. */
export type ToWorker =
    | {
          readonly kind: 'call';
          readonly id: number;
          readonly actionId: string | undefined;
          readonly store: string;
          readonly method: string;
          readonly args: readonly unknown[];
      }
    | { readonly kind: 'close' };

/** What the storage worker sends back. */
export type FromWorker =
    | { readonly kind: 'state'; readonly state: StorageState }
    | { readonly kind: 'log'; readonly line: string }
    | { readonly kind: 'result'; readonly id: number; readonly value: unknown }
    | { readonly kind: 'failed'; readonly id: number; readonly code: string };
