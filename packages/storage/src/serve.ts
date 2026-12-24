import type { MessagePort } from 'node:worker_threads';

import { type Logger, MichigoError } from '@michigo/core';

import type { FromWorker, StorageState, ToWorker } from './messages';
import type { Migration } from './migrations';
import { openDatabase } from './open';
import { type Stores, createStores } from './stores';

export interface ServeOptions {
    readonly port: MessagePort;
    readonly dataDir: string;
    readonly log: Logger;
    readonly now?: () => number;
    readonly migrations?: readonly Migration[];
    readonly busyTimeoutMs?: number;
}

/**
 * The storage worker: opens the database, then answers the calls of `createStorageClient`.
 * It closes its port on `close` and when the database does not open, which ends the worker.
 */
export async function serveStorage(options: ServeOptions): Promise<void> {
    const { port, log, now = () => Temporal.Now.instant().epochMilliseconds } = options;
    const post = (message: FromWorker) => {
        port.postMessage(message);
    };
    const setState = (state: StorageState) => {
        post({ kind: 'state', state });
    };
    const started = performance.now();

    try {
        const db = await openDatabase({
            ...options,
            now,
            onMigrating({ done, total }) {
                setState({ state: 'migrating', percent: Math.round((done / total) * 100) });
            }
        });
        const stores = createStores(db, now);

        // The other side can go away without a `close`, and an open file cannot be deleted on Windows.
        port.on('close', () => {
            if (db.isOpen) {
                db.close();
            }
        });
        port.on('message', (message: ToWorker) => {
            if (message.kind === 'close') {
                db.close();
                port.close();
            } else {
                void answer(stores, message, log).then(post);
            }
        });
        log.info('storage', 'storage.ready', { durationMs: since(started) });
        setState({ state: 'ready' });
    } catch (error) {
        log.error('storage', 'storage.open.failed', { durationMs: since(started) }, error);
        setState({ state: 'failed', code: codeOf(error) });
        port.close();
    }
}

async function answer(
    stores: Stores,
    { id, actionId, store, method, args }: ToWorker & { kind: 'call' },
    log: Logger
): Promise<FromWorker> {
    const started = performance.now();
    const fields = () => ({ actionId, call: `${store}.${method}`, durationMs: since(started) });

    try {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only createStorageClient sends calls, and its types allow no other name.
        const methods = stores[store as keyof Stores] as unknown as Record<
            string,
            (...values: readonly unknown[]) => Promise<unknown>
        >;
        const value = await methods[method]?.(...args);

        log.info('storage', 'storage.call.done', fields());

        return { kind: 'result', id, value };
    } catch (error) {
        log.error('storage', 'storage.call.failed', fields(), error);

        return { kind: 'failed', id, code: codeOf(error) };
    }
}

// Any other error can hold a path or a value in its message, so it stays in the log.
function codeOf(error: unknown): string {
    return error instanceof MichigoError ? error.message : 'storage.failed';
}

function since(started: number): number {
    return Math.round(performance.now() - started);
}
