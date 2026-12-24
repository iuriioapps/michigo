import { MichigoError } from '@michigo/core';
import { type ClientContext, type ClientLink, ORPCError, createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/message-port';

import type { FromWorker, StorageState, ToWorker } from './messages';
import type { StorageRouterClient } from './router';
import { ACTION_ID, copyWhole, createCallPort } from './rpc';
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

interface CallContext {
    readonly actionId: string | undefined;
}

/** The calls to one worker. */
interface Calls {
    readonly link: ClientLink<CallContext>;
    readonly receive: (data: unknown) => void;
    /** Fails every call that has no answer yet. */
    readonly close: () => void;
}

export function createStorageClient(options: StorageClientOptions): StorageClient {
    const { now = () => performance.now() } = options;
    let readyAt = 0;
    let state: StorageState = { state: 'opening' };
    let closing: PromiseWithResolvers<void> | undefined;
    let worker: StorageWorker | undefined;
    let calls: Calls | undefined;

    function setState(next: StorageState) {
        state = next;
        options.onState(next);
    }

    function endCalls() {
        const ended = calls;

        calls = undefined;
        ended?.close();
    }

    function receive(message: FromWorker) {
        switch (message.kind) {
            case 'log': {
                options.onLog(message.line);
                break;
            }
            case 'state': {
                if (message.state.state === 'ready') {
                    readyAt = now();
                } else if (message.state.state === 'failed') {
                    // Before the state: a listener can call a store or retry at once.
                    endCalls();
                }
                setState(message.state);
                break;
            }
            default: {
                calls?.receive(message.data);
            }
        }
    }

    function start() {
        const current = options.start();

        worker = current;
        calls = createCalls(current);
        setState({ state: 'opening' });
        current.on('message', receive);
        current.on('error', options.onError);
        current.on('exit', () => {
            // A retry can start the next worker before a failed one has ended.
            if (worker !== current) {
                return;
            }
            worker = undefined;
            endCalls();
            closing?.resolve();
            if (closing !== undefined || state.state === 'failed') {
                return;
            }
            // The calls it held are lost. The learner restarts a worker that never ran for long.
            const wasStable = state.state === 'ready' && now() - readyAt >= STABLE_MS;

            if (wasStable) {
                start();
            } else {
                setState({ state: 'failed', code: 'storage.stopped' });
            }
        });
    }

    // The code of a call that no worker answers.
    const lost = () =>
        new MichigoError(
            closing === undefined && state.state === 'failed'
                ? asCode(state.code)
                : 'storage.stopped'
        );

    const call =
        (actionId: string | undefined): ClientLink<ClientContext>['call'] =>
        async (path, input, callOptions) => {
            const current = calls;

            // oRPC never answers a call on a port that has closed.
            if (closing !== undefined || current === undefined) {
                throw lost();
            }
            try {
                // A call made before the database is open waits in the port of the worker.
                return await current.link.call(path, input, {
                    ...callOptions,
                    context: { actionId }
                });
            } catch (error) {
                if (error instanceof ORPCError) {
                    throw new MichigoError(asCode(error.code), { cause: error });
                }
                throw calls === current ? error : lost();
            }
        };

    start();

    return {
        stores(actionId) {
            return createORPCClient<StorageRouterClient>({ call: call(actionId) });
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
                    const current = worker;

                    // oRPC posts a call a few promises late, and `close` must not overtake it.
                    setImmediate(() => {
                        send(current, { kind: 'close' });
                    });
                }
            }
            await closing.promise;
        }
    };
}

function createCalls(worker: StorageWorker): Calls {
    const { port, receive, close } = createCallPort(data => {
        send(worker, { kind: 'call', data });
    });
    const link = new RPCLink<CallContext>({
        ...copyWhole,
        port,
        headers: ({ context }) => ({ [ACTION_ID]: context.actionId })
    });

    return { link, receive, close };
}

function send(worker: StorageWorker, message: ToWorker) {
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker thread, not a window.
    worker.postMessage(message);
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the worker sends only codes.
const asCode = (code: string) => code as `${string}.${string}`;
