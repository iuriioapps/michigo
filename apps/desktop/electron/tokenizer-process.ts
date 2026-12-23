// oxlint-disable unicorn/require-post-message-target-origin -- the port of a utility process, not a window.
import { createLogger } from '@michigo/log';
import { serveTokenizer } from '@michigo/tokenizer/serve';

// main.ts passes these when it starts this utility process.
const [dictionaryDir = '', dataDir = '', homeDir = ''] = process.argv.slice(2);
const { parentPort } = process;

const answer = serveTokenizer({
    dictionaryDir,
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
