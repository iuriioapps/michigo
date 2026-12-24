import { MichigoError } from '@michigo/core';

import type { FromWorker, StorageState, ToWorker } from './messages';
import type { Stores } from './stores';

/** The part of a `node:worker_threads` Worker that the client uses. */
export interface StorageWorker {
    postMessage(message: ToWorker): void;
    on(event: 'message', listener: (message: FromWorker) => void): unknown;
    on(event: 'error', listener: (error: unknown) => void): unknown;
    on(event: 'exit', listener: () => void): unknown;
}

export interface StorageClientOptions {
    /** Starts the worker that runs `serveStorage`. */
    readonly start: () => StorageWorker;
    readonly onState: (state: StorageState) => void;
    /** Receives each finished log line of the worker. */
    readonly onLog: (line: string) => void;
    /** Receives the error that ended the worker. */
    readonly onError: (error: unknown) => void;
    /** A clock in milliseconds. */
    readonly now?: () => number;
}

// A worker that dies sooner after it got ready would most likely do so again, without end.
const STABLE_MS = 5000;

export interface StorageClient {
    /** The stores, whose log lines carry `actionId`. A call waits until the database is open. */
    stores(actionId?: string): Stores;
    /** Tries again after the database did not open. Does nothing in any other state. */
    retry(): void;
    /** Closes the database, so that no write is left in the WAL file. */
    close(): Promise<void>;
}

interface Call {
    readonly message: ToWorker & { kind: 'call' };
    readonly resolve: (value: unknown) => void;
    readonly reject: (error: MichigoError) => void;
}

export function createStorageClient(options: StorageClientOptions): StorageClient {
    const { now = () => performance.now() } = options;
    const calls = new Map<number, Call>();
    let readyAt = 0;
    let nextId = 0;
    let state: StorageState = { state: 'opening' };
    let closing: PromiseWithResolvers<void> | undefined;
    let worker: StorageWorker | undefined;

    function post(message: ToWorker) {
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker thread, not a window.
        worker?.postMessage(message);
    }

    function setState(next: StorageState) {
        state = next;
        options.onState(next);
    }

    function rejectAll(code: `${string}.${string}`) {
        for (const call of calls.values()) {
            call.reject(new MichigoError(code));
        }
        calls.clear();
    }

    function receive(message: FromWorker) {
        switch (message.kind) {
            case 'log': {
                options.onLog(message.line);
                break;
            }
            case 'state': {
                setState(message.state);
                if (message.state.state === 'ready') {
                    readyAt = now();
                    for (const call of calls.values()) {
                        post(call.message);
                    }
                } else if (message.state.state === 'failed') {
                    rejectAll(asCode(message.state.code));
                }
                break;
            }
            case 'result': {
                calls.get(message.id)?.resolve(message.value);
                calls.delete(message.id);
                break;
            }
            default: {
                calls.get(message.id)?.reject(new MichigoError(asCode(message.code)));
                calls.delete(message.id);
            }
        }
    }

    function start() {
        const current = options.start();

        worker = current;
        setState({ state: 'opening' });
        current.on('message', receive);
        current.on('error', options.onError);
        current.on('exit', () => {
            // A retry can start the next worker before a failed one has ended.
            if (worker !== current) {
                return;
            }
            worker = undefined;
            closing?.resolve();
            if (closing !== undefined || state.state === 'failed') {
                return;
            }
            // The calls it held are lost. The learner restarts a worker that never ran for long.
            const wasStable = state.state === 'ready' && now() - readyAt >= STABLE_MS;

            rejectAll('storage.stopped');
            if (wasStable) {
                start();
            } else {
                setState({ state: 'failed', code: 'storage.stopped' });
            }
        });
    }

    async function send(
        actionId: string | undefined,
        store: string,
        method: string,
        args: readonly unknown[]
    ): Promise<unknown> {
        if (closing !== undefined) {
            throw new MichigoError('storage.stopped');
        }
        if (state.state === 'failed') {
            throw new MichigoError(asCode(state.code));
        }
        const { promise, resolve, reject } = Promise.withResolvers<unknown>();
        const id = nextId;
        const message = { kind: 'call', id, actionId, store, method, args } as const;

        nextId += 1;
        calls.set(id, { message, resolve, reject });
        if (state.state === 'ready') {
            post(message);
        }

        return promise;
    }

    start();

    return {
        stores(actionId) {
            const remote = (store: keyof Stores) =>
                new Proxy(
                    {},
                    {
                        get:
                            (_target, method) =>
                            async (...args: readonly unknown[]) =>
                                send(actionId, store, String(method), args)
                    }
                );

            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the worker answers each name with the store method of that name.
            return { projects: remote('projects'), settings: remote('settings') } as Stores;
        },
        retry() {
            if (state.state === 'failed') {
                start();
            }
        },
        async close() {
            if (closing === undefined) {
                closing = Promise.withResolvers();
                if (worker === undefined) {
                    closing.resolve();
                } else {
                    post({ kind: 'close' });
                }
            }
            await closing.promise;
            rejectAll('storage.stopped');
        }
    };
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the worker sends only codes.
const asCode = (code: string) => code as `${string}.${string}`;
