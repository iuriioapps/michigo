import { parentPort, workerData } from 'node:worker_threads';

import { createLogger } from '@michigo/log';
import { serveStorage } from '@michigo/storage';

/** What main hands the worker when it starts it. */
export interface StorageWorkerData {
    readonly dataDir: string;
    readonly homeDir: string;
}

if (parentPort === null) {
    throw new Error('The storage worker runs in a worker thread.');
}
const port = parentPort;
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- main.ts starts this worker with this type.
const { dataDir, homeDir } = workerData as StorageWorkerData;

void serveStorage({
    port,
    dataDir,
    log: createLogger({
        process: 'storage',
        dataDir,
        homeDir,
        // Main appends the line, because one process owns the log file.
        write: line => {
            port.postMessage({ kind: 'log', line });
        }
    })
});
