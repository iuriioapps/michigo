// oxlint-disable unicorn/require-post-message-target-origin -- the port of a utility process, not a window.
import { createLogger } from '@michigo/log';
import type { SourceInput } from '@michigo/source';
import { serveTokenizer } from '@michigo/tokenizer/serve';

import { readSourceWords } from './read-source-words';

// main.ts passes these when it starts this utility process.
const [dictionaryDir = '', dataDir = '', homeDir = ''] = process.argv.slice(2);
const { parentPort } = process;

const answer = serveTokenizer({
    dictionaryDir,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only add-source.ts calls `run`.
    run: (input, readText) => readSourceWords(input as SourceInput, readText),
    post: message => {
        parentPort.postMessage(message);
    },
    log: createLogger({
        process: 'tokenizer',
        dataDir,
        homeDir,
        // Main appends the line, because one process owns the log file.
        write: line => {
            parentPort.postMessage({ kind: 'log', line });
        }
    })
});

parentPort.on('message', ({ data }) => {
    answer(data);
});
