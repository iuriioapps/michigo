import { EventEmitter } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it as base, vi } from 'vitest';

import { type BatchWorkerData, createBatchReader, serveBatch } from './batch';

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dir', async ({}, { onCleanup }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-import-'));
    onCleanup(() => rm(dir, { recursive: true, force: true }));
    await writeFile(path.join(dir, '1.txt'), '朝');
    await writeFile(path.join(dir, '2.txt'), '昼');

    return dir;
});

const terminate = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

/** A worker in this thread, whose messages come later as they do from a real one. */
function start(data: BatchWorkerData) {
    const port = new EventEmitter();
    const worker = Object.assign(new EventEmitter(), {
        postMessage: (message: 'next') => {
            setImmediate(() => port.emit('message', message));
        },
        terminate
    });
    const answer = Object.assign(port, {
        postMessage: (message: unknown) => {
            setImmediate(() => worker.emit('message', structuredClone(message)));
        }
    });
    void serveBatch(answer, data);

    return worker;
}

/** A reader whose worker only sends this event. */
const broken = (event: string, value: unknown) =>
    createBatchReader(() => {
        const worker = Object.assign(new EventEmitter(), {
            postMessage: () => undefined,
            terminate
        });
        setImmediate(() => worker.emit(event, value));

        return worker;
    });

const collect = async <Item>(items: AsyncGenerator<Item>) => {
    const all: Item[] = [];
    for await (const item of items) {
        all.push(item);
    }

    return all;
};

describe('createBatchReader', () => {
    it('plans a selection in a worker, and reads its files one by one in another', async ({
        dir
    }) => {
        const reader = createBatchReader(start);

        const steps = await collect(reader.plan([dir]));
        const last = steps.at(-1);
        const files = last?.kind === 'plan' ? last.plan.files : [];

        expect(steps[0]).toEqual({ kind: 'progress', done: 0, total: 2 });
        expect(files.map(({ title }) => title)).toEqual(['1', '2']);
        expect(terminate).toHaveBeenCalledOnce();
        const [first] = files;
        await rm(path.join(dir, '2.txt'));
        const read = await collect(reader.read([dir], files));
        expect(read).toEqual([
            { id: first?.id, title: '1', input: expect.objectContaining({ fileName: '1.txt' }) },
            { id: files[1]?.id, code: 'source.unreadable' }
        ]);
        expect(terminate).toHaveBeenCalledTimes(2);
    });

    it('ends the worker when the page cancels or stops to read', async ({ dir }) => {
        const reader = createBatchReader(start);
        const controller = new AbortController();
        const planned = collect(reader.plan([dir], controller.signal));
        controller.abort();
        await expect(planned).rejects.toThrow('aborted');
        expect(terminate).toHaveBeenCalledOnce();

        for await (const _ of reader.read([dir], [{ id: '0/1.txt', hash: '' }])) {
            break;
        }
        expect(terminate).toHaveBeenCalledTimes(2);
    });

    it('fails with a code when the worker fails or stops', async ({ dir }) => {
        await expect(collect(broken('exit', 1).plan([dir]))).rejects.toThrow('batch.stopped');
        await expect(collect(broken('error', new Error('x')).plan([dir]))).rejects.toThrow('x');
        await expect(
            collect(broken('message', { kind: 'failed', code: 'source.changed' }).read([dir], []))
        ).rejects.toThrow('source.changed');
    });
});
