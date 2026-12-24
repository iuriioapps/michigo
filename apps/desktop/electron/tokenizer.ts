import path from 'node:path';

import { TOKENIZER_BUILD, type TokenizerClient, createTokenizerClient } from '@michigo/tokenizer';
import { utilityProcess } from 'electron';

import type { TokenizerSetup } from './tokenizer-setup';

export interface TokenizerOptions {
    /** The folder of the bundle, which holds `tokenizer-process.js`. */
    readonly moduleDir: string;
    readonly dataDir: string;
    readonly homeDir: string;
    readonly onLog: (line: string) => void;
    readonly onExit: (code: number) => void;
}

/** Holds one folder for each build. */
export function tokenizerRoot(dataDir: string): string {
    return path.join(dataDir, 'tokenizer');
}

/** The tokenizer in a utility process of its own, which the first call starts. */
export function createTokenizer(options: TokenizerOptions): TokenizerClient {
    const { moduleDir, dataDir, homeDir, onLog, onExit } = options;

    return createTokenizerClient({
        start: () =>
            utilityProcess.fork(
                path.join(moduleDir, 'tokenizer-process.js'),
                [path.join(tokenizerRoot(dataDir), TOKENIZER_BUILD.name), dataDir, homeDir],
                { serviceName: 'Michigo Tokenizer' }
            ),
        onLog,
        onExit
    });
}

/** Opens the dictionary as soon as it is installed, so that the first Source does not wait for it. */
export async function warmUp(
    setup: Pick<TokenizerSetup, 'subscribe'>,
    tokenizer: Pick<TokenizerClient, 'tokenize'>
): Promise<void> {
    for await (const { state } of setup.subscribe()) {
        if (state === 'ready') {
            // The process logs why it fails, and the first Source tries again.
            await tokenizer.tokenize(['']).catch(() => undefined);

            return;
        }
    }
}
