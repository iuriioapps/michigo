// oxlint-disable unicorn/require-post-message-target-origin -- the port of a worker thread, not a window.
import { type EventEmitter, on } from 'node:events';

import { MichigoError } from '@michigo/core';
import type { BatchPlan } from '@michigo/core/schemas';
import { type BatchFile, type ChosenFile, planBatch, readBatch } from '@michigo/source';

/** What main hands the worker when it starts it: a selection to plan, or the files of a plan to read. */
export interface BatchWorkerData {
    readonly paths: readonly string[];
    readonly chosen?: readonly ChosenFile[];
}

export type PlanStep =
    | { readonly kind: 'progress'; readonly done: number; readonly total: number }
    | { readonly kind: 'plan'; readonly plan: BatchPlan };

type FromWorker =
    | PlanStep
    | { readonly kind: 'file'; readonly file: BatchFile }
    | { readonly kind: 'end' }
    | { readonly kind: 'failed'; readonly code: Code };

type Code = `${string}.${string}`;

/** Unpacks, parses and hashes the files of a batch, which is too much for the main thread. */
export interface BatchReader {
    /** Ends with the plan. */
    plan(paths: readonly string[], signal?: AbortSignal): AsyncGenerator<PlanStep, void>;
    /** Reads each file only when it is asked for. */
    read(
        paths: readonly string[],
        chosen: readonly ChosenFile[],
        signal?: AbortSignal
    ): AsyncGenerator<BatchFile, void>;
}

/** The part of a `node:worker_threads` Worker that main uses. */
export interface BatchWorker extends EventEmitter {
    postMessage(message: 'next'): void;
    terminate(): Promise<unknown>;
}

/** Each batch gets a worker of its own. Its end stops a file that is read, which no signal can. */
export function createBatchReader(start: (data: BatchWorkerData) => BatchWorker): BatchReader {
    async function* messages(data: BatchWorkerData, signal?: AbortSignal) {
        const worker = start(data);
        // One that comes after the loop has ended would reach the process.
        worker.on('error', () => undefined);

        try {
            // An `error` of the worker fails the loop.
            const received = on(worker, 'message', { signal, close: ['exit'] });

            for (;;) {
                if (data.chosen !== undefined) {
                    worker.postMessage('next');
                }
                const { done, value } = await received.next();

                if (done === true) {
                    throw new MichigoError('batch.stopped');
                }
                // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `serveBatch` sends only these.
                const [message] = value as [FromWorker];

                if (message.kind === 'failed') {
                    throw new MichigoError(message.code);
                }
                yield message;
            }
        } finally {
            await worker.terminate();
        }
    }

    return {
        async *plan(paths, signal) {
            for await (const message of messages({ paths }, signal)) {
                if (message.kind === 'progress') {
                    yield message;
                } else if (message.kind === 'plan') {
                    yield message;

                    return;
                }
            }
        },
        async *read(paths, chosen, signal) {
            for await (const message of messages({ paths, chosen }, signal)) {
                if (message.kind !== 'file') {
                    return;
                }
                yield message.file;
            }
        }
    };
}

/** The part of the worker's port that `serveBatch` uses. */
export interface BatchPort {
    on(event: 'message', listener: () => void): unknown;
    postMessage(message: FromWorker): void;
}

/** The other end of `createBatchReader`. */
export async function serveBatch(
    port: BatchPort,
    { paths, chosen }: BatchWorkerData
): Promise<void> {
    if (chosen !== undefined) {
        const files = readBatch(paths, chosen);

        port.on('message', () => {
            files.next().then(
                ({ value }) => {
                    port.postMessage(
                        value === undefined ? { kind: 'end' } : { kind: 'file', file: value }
                    );
                },
                (error: unknown) => {
                    port.postMessage({ kind: 'failed', code: codeOf(error) });
                }
            );
        });

        return;
    }
    let shown = 0;

    try {
        const plan = await planBatch(paths, {
            onProgress(done, total) {
                // A page shows no more, and each one costs main a little.
                if (performance.now() - shown >= 50) {
                    shown = performance.now();
                    port.postMessage({ kind: 'progress', done, total });
                }
            }
        });
        port.postMessage({ kind: 'plan', plan });
    } catch (error) {
        port.postMessage({ kind: 'failed', code: codeOf(error) });
    }
}

// Any other error can hold a path in its message.
const codeOf = (error: unknown): Code =>
    error instanceof MichigoError && isCode(error.message) ? error.message : 'batch.failed';

const isCode = (text: string): text is Code => text.includes('.');
