import path from 'node:path';

import { TOKENIZER_BUILD, type TokenizerClient, createTokenizerClient } from '@michigo/tokenizer';
import { utilityProcess } from 'electron';

export interface TokenizerOptions {
    /** The folder of the bundle, which holds `tokenizer-process.js`. */
    readonly moduleDir: string;
    readonly dataDir: string;
    readonly homeDir: string;
    readonly onLog: (line: string) => void;
    readonly onExit: (code: number) => void;
}

/** One folder for each build, so a new one downloads beside the one in use. */
export function tokenizerDictionaryDir(dataDir: string): string {
    return path.join(dataDir, 'tokenizer', TOKENIZER_BUILD.name);
}

/** The tokenizer in a utility process of its own, which the first call starts. */
export function createTokenizer(options: TokenizerOptions): TokenizerClient {
    const { moduleDir, dataDir, homeDir, onLog, onExit } = options;

    return createTokenizerClient({
        start: () =>
            utilityProcess.fork(
                path.join(moduleDir, 'tokenizer-process.js'),
                [tokenizerDictionaryDir(dataDir), dataDir, homeDir],
                { serviceName: 'Michigo Tokenizer' }
            ),
        onLog,
        onExit
    });
}
