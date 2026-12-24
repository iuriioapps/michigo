import type { TokenizerState } from '@michigo/core/schemas';

import { createRpcContext } from '../rpc';
import { createMainErrors } from '../rpc/app';
import type { RpcContext } from '../rpc/base';
import { createStartup } from '../startup';
import { createStateStream } from '../state-stream';
import { captureLogs } from './logs';
import { createTestStores } from './stores';

/** A context for the router, with stores that keep their data in memory. */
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
