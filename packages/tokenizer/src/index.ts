import type { ModuleInfo } from '@michigo/core/schemas';

export { TOKENIZER_BUILD } from './build';
export * from './client';
export type { Token } from './dictionary';
export * from './serve';

/**
 * Japanese tokenization with the native Lindera binding.
 * `createTokenizerClient` runs in main, `serveTokenizer` in a utility process.
 */
export const tokenizerModule: ModuleInfo = {
    name: '@michigo/tokenizer',
    version: '1.0.0',
    status: 'ready'
};
