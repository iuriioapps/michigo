import { parentPort, workerData } from 'node:worker_threads';

import { type BatchWorkerData, serveBatch } from './batch';

if (parentPort === null) {
    throw new Error('The batch worker runs in a worker thread.');
}
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- main.ts starts this worker with this type.
await serveBatch(parentPort, workerData as BatchWorkerData);
