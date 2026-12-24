import { EventEmitter } from 'node:events';
import { MessageChannel } from 'node:worker_threads';

import type { Logger } from '@michigo/core';
import { describe, expect, it as base, onTestFinished, vi } from 'vitest';

import { type StorageWorker, createStorageClient } from './client';
import type { StorageState } from './messages';
import { migrations } from './migrations';
import { type ServeOptions, serveStorage } from './serve';
import { dataDir as dataDirFixture } from './test/fixtures';

const it = base.extend('dataDir', dataDirFixture);

interface Line {
    level: string;
    event: string;
    fields: Record<string, unknown>;
    error: unknown;
}

// The worker side on a real port in this thread, and the `exit` a real worker sends when its port closes.
function setup(dataDir: string, serve: Partial<ServeOptions> | 'never' = {}) {
    const states: StorageState[] = [];
    const lines: Line[] = [];
    const workers: (StorageWorker & { die: () => void })[] = [];
    const write =
        (level: string): Logger['info'] =>
        (_scope, event, fields = {}, error) => {
            lines.push({ level, event, fields, error });
        };
    const log = { info: write('info'), warn: write('warn'), error: write('error') };
    let time = 0;
    const client = createStorageClient({
        now: () => time,
        start() {
            const { port1, port2 } = new MessageChannel();
            const events = new EventEmitter();
            port1.on('message', message => events.emit('message', message));
            // After the listeners of the worker side, which close the database.
            port2.on('close', () => setImmediate(() => events.emit('exit')));
            const worker = Object.assign(events, {
                postMessage: (message: unknown) => {
                    port1.postMessage(message);
                },
                die: () => {
                    events.emit('error', new Error('out of memory'));
                    port1.close();
                }
            });

            workers.push(worker);
            if (serve !== 'never') {
                void serveStorage({ port: port2, dataDir, log, busyTimeoutMs: 20, ...serve });
            }

            return worker;
        },
        onState: state => states.push(state),
        onLog: () => undefined,
        onError: vi.fn<(error: unknown) => void>()
    });
    onTestFinished(() => client.close());

    const wait = (ms: number) => {
        time += ms;
    };

    return { client, states, lines, workers, wait };
}

describe('createStorageClient', () => {
    it('answers calls made before the database is open, and keeps Projects across a restart', async ({
        dataDir
    }) => {
        const first = setup(dataDir);
        const created = await first.client.stores().projects.create({ name: 'Starfall' });
        await first.client.stores().projects.create({ name: '風の図書館' });
        await first.client.close();

        const second = setup(dataDir);
        const projects = await second.client.stores().projects.list();

        expect(projects.map(project => project.name)).toEqual(['Starfall', '風の図書館']);
        expect(projects[0]).toEqual(created);
        expect(second.states).toEqual([{ state: 'opening' }, { state: 'ready' }]);
    });

    it('logs each call with its actionId and without its input', async ({ dataDir }) => {
        const { client, lines } = setup(dataDir);

        await client.stores('action-1').projects.create({ name: 'Starfall' });

        expect(lines.at(-1)).toMatchObject({
            level: 'info',
            event: 'storage.call.done',
            fields: { actionId: 'action-1', call: 'projects.create' }
        });
        expect(JSON.stringify(lines)).not.toContain('Starfall');
    });

    it('answers a failed call with a code, and logs the error', async ({ dataDir }) => {
        const { client, lines } = setup(dataDir, { now: () => -1 });

        await expect(client.stores().projects.create({ name: 'Starfall' })).rejects.toThrow(
            'storage.failed'
        );
        expect(lines.at(-1)).toMatchObject({ level: 'error', event: 'storage.call.failed' });
        expect(lines.at(-1)?.error).toBeInstanceOf(Error);
    });

    it('reports a migration of existing data', async ({ dataDir }) => {
        const older = setup(dataDir);
        await expect.poll(() => older.states.at(-1)).toEqual({ state: 'ready' });
        await older.client.close();

        const next = { version: migrations.length + 1, up: () => undefined };
        const { states } = setup(dataDir, { migrations: [...migrations, next] });

        await expect.poll(() => states.at(-1)).toEqual({ state: 'ready' });
        expect(states).toEqual([
            { state: 'opening' },
            { state: 'migrating', percent: 0 },
            { state: 'migrating', percent: 100 },
            { state: 'ready' }
        ]);
    });

    it('fails its calls while another process holds the file, and opens it on retry', async ({
        dataDir
    }) => {
        const holder = setup(dataDir);
        await holder.client.stores().projects.create({ name: 'Starfall' });
        const { client, states } = setup(dataDir);

        await expect(client.stores().projects.list()).rejects.toThrow('storage.inUse');
        await expect(client.stores().projects.list()).rejects.toThrow('storage.inUse');
        expect(states.at(-1)).toEqual({ state: 'failed', code: 'storage.inUse' });

        await holder.client.close();
        client.retry();

        await expect(client.stores().projects.list()).resolves.toHaveLength(1);
        // Nothing to retry once it is open.
        client.retry();
        expect(states.at(-1)).toEqual({ state: 'ready' });
    });

    it('starts a new worker when one dies, and fails only the calls it held', async ({
        dataDir
    }) => {
        const { client, workers, wait } = setup(dataDir);
        const kept = await client.stores().projects.create({ name: 'Starfall' });
        wait(5000);

        const held = client.stores().projects.list();
        workers[0]?.die();

        await expect(held).rejects.toThrow('storage.stopped');
        await expect(client.stores().projects.list()).resolves.toEqual([kept]);
        expect(workers).toHaveLength(2);
    });

    it('waits for a retry when a worker dies soon after it got ready', async ({ dataDir }) => {
        const { client, workers, states, wait } = setup(dataDir);
        await client.stores().projects.list();
        wait(4999);

        workers[0]?.die();

        await expect
            .poll(() => states.at(-1))
            .toEqual({ state: 'failed', code: 'storage.stopped' });
        expect(workers).toHaveLength(1);

        client.retry();
        await expect(client.stores().projects.list()).resolves.toEqual([]);
    });

    it('does not start again when the worker dies before the database is open', async ({
        dataDir
    }) => {
        const { client, workers, states } = setup(dataDir, 'never');

        workers[0]?.die();

        await expect(client.stores().projects.list()).rejects.toThrow('storage.stopped');
        expect(states.at(-1)).toEqual({ state: 'failed', code: 'storage.stopped' });
        expect(workers).toHaveLength(1);
    });

    it('takes no call after close', async ({ dataDir }) => {
        const { client } = setup(dataDir);

        await client.close();
        await client.close();

        await expect(client.stores().projects.list()).rejects.toThrow('storage.stopped');
    });
});
