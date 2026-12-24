import type { TokenizerState } from '@michigo/core/schemas';
import { planBatch, readBatch } from '@michigo/source';
import { createTestStores } from '@michigo/storage/testing';

import { createRpcContext } from '../rpc';
import { createMainErrors } from '../rpc/app';
import type { RpcContext } from '../rpc/base';
import { createStartup } from '../startup';
import { createStateStream } from '../state-stream';
import { captureLogs } from './logs';

/** A context for the router, with the real stores on a database in memory. */
export function createTestContext(overrides: Partial<RpcContext> = {}): RpcContext {
    const stores = createTestStores();

    return createRpcContext({
        log: captureLogs(),
        logTail: async () => [],
        mainErrors: createMainErrors(),
        startup: createStartup(() => undefined),
        tokenizerSetup: {
            ...createStateStream<TokenizerState>({ state: 'ready' }),
            start: async () => undefined,
            stop: async () => undefined,
            installed: () => undefined
        },
        tokenizer: {
            run: async () => {
                throw new Error('no tokenizer in this test');
            },
            setUserWords: () => undefined
        },
        // In this process, without a worker.
        batch: {
            async *plan(paths) {
                yield { kind: 'plan', plan: await planBatch(paths) };
            },
            read: (paths, chosen) => readBatch(paths, chosen)
        },
        manifest: {
            info: async () => ({ url: 'https://example.org/', own: true, items: [] }),
            archiveUrls: async () => []
        },
        applyTheme: () => undefined,
        dataDir: '/data',
        stores: () => stores,
        ...overrides
    });
}
