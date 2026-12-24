import type { MessagePort } from 'node:worker_threads';

import { type Logger, MichigoError } from '@michigo/core';
import { ORPCError } from '@orpc/server';
import { RPCHandler } from '@orpc/server/message-port';

import type { FromWorker, StorageState, ToWorker } from './messages';
import type { Migration } from './migrations';
import { openDatabase } from './open';
import { createStorageRouter } from './router';
import { ACTION_ID, copyWhole, createCallPort } from './rpc';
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
        const calls = createCallPort(data => {
            post({ kind: 'call', data });
        });

        createHandler(createStores(db, now, log), log).upgrade(calls.port, { context: {} });

        // The other side can go away without a `close`, and an open file cannot be deleted on Windows.
        port.on('close', () => {
            if (db.isOpen) {
                db.close();
            }
        });
        port.on('message', (message: ToWorker) => {
            if (message.kind === 'close') {
                // Aborts the streams first, because each would keep the worker alive to its end.
                calls.close();
                db.close();
                port.close();
            } else {
                calls.receive(message.data);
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

interface CallContext {
    readonly actionId?: string | undefined;
}

function createHandler(stores: Stores, log: Logger): RPCHandler<CallContext> {
    return new RPCHandler<CallContext>(createStorageRouter(stores), {
        ...copyWhole,
        interceptors: [
            async options => {
                const actionId = options.request.headers[ACTION_ID]?.toString();

                return options.next({ ...options, context: { actionId } });
            }
        ],
        clientInterceptors: [
            async options => {
                const started = performance.now();
                const fields = () => ({
                    actionId: options.context.actionId,
                    call: options.path.join('.'),
                    durationMs: since(started)
                });

                try {
                    const value = await options.next();

                    log.info('storage', 'storage.call.done', fields());

                    return value;
                } catch (error) {
                    log.error('storage', 'storage.call.failed', fields(), error);
                    throw new ORPCError(codeOf(error));
                }
            }
        ]
    });
}

// Any other error can hold a path or a value in its message, so it stays in the log.
function codeOf(error: unknown): string {
    return error instanceof MichigoError ? error.message : 'storage.failed';
}

function since(started: number): number {
    return Math.round(performance.now() - started);
}
