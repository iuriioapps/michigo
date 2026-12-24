import { EventEmitter } from 'node:events';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { MessageChannel } from 'node:worker_threads';

import type { Logger } from '@michigo/core';
import { describe, expect, it as base, onTestFinished, vi } from 'vitest';

import { type StorageWorker, createStorageClient } from './client';
import type { StorageState } from './messages';
import { migrations } from './migrations';
import { type ServeOptions, serveStorage } from './serve';
import { dataDir as dataDirFixture, market } from './test/fixtures';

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

    it('reaches every store method with its input', async ({ dataDir }) => {
        const { coverage, projects, settings, snapshots, sources, words } =
            setup(dataDir).client.stores();
        const renamed = await projects.create({ name: 'Starfall' });
        const deleted = await projects.create({ name: 'Lyrics' });

        await projects.rename({ id: renamed.id, name: '星降る森' });
        await projects.delete({ id: deleted.id });
        await settings.set({ theme: 'dark' });
        const source = await sources.create(market(renamed.id));
        await words.setKnown({ ids: [1], known: true });
        await coverage.setOptions({ projectId: renamed.id, target: 80 });

        await expect(projects.list()).resolves.toEqual([{ ...renamed, name: '星降る森' }]);
        await expect(settings.get()).resolves.toMatchObject({ theme: 'dark' });
        await expect(sources.list(renamed.id)).resolves.toEqual([source]);
        await expect(sources.read(source.id)).resolves.toMatchObject({ source });
        await expect(coverage.ofProject(renamed.id)).resolves.toMatchObject({
            percent: 25,
            target: 80
        });
        await expect(coverage.ofSource(source.id)).resolves.toMatchObject({ percent: 25 });
        await expect(coverage.inProject(renamed.id)).resolves.toEqual([
            expect.objectContaining({ id: source.id, percent: 25, words: 3, knownWords: 1 })
        ]);
        const promoted = await words.make({ kind: 'promoted', text: '魔導書', reading: '' });
        await expect(words.get(promoted)).resolves.toMatchObject({ kind: 'promoted' });
        await words.delete([promoted]);
        await expect(words.add([{ kind: 'userWord', text: '魔導書' }])).resolves.toBe(0);
        await words.edit({ id: 1, translation: 'morning' });
        await expect(words.get(1)).resolves.toMatchObject({ id: 1, translation: 'morning' });
        await expect(
            words.list({
                scope: { kind: 'source', id: source.id },
                known: 'known',
                sort: { by: 'occurrences', desc: true },
                offset: 0,
                limit: 10
            })
        ).resolves.toMatchObject({ total: 1, rows: [{ wordId: 1 }] });
        await expect(
            words.select({
                kind: 'unknown',
                view: { scope: { kind: 'source', id: source.id }, known: 'all' },
                words: { ids: [1, 2] }
            })
        ).resolves.toEqual([1]);
        await expect(
            words.filterValues({ scope: { kind: 'source', id: source.id }, known: 'known' })
        ).resolves.toMatchObject({ kind: [{ value: 'word', count: 1 }] });
        await expect(
            words.exportCsv({
                scope: { kind: 'source', id: source.id },
                known: 'known',
                sort: { by: 'word', desc: false }
            })
        ).resolves.toMatchObject({ count: 1 });
        await expect(words.count()).resolves.toMatchObject({ known: 1 });
        await expect(words.knownIn(source.id)).resolves.toEqual([1]);
        await expect(words.delete([3])).resolves.toBe(1);
        await expect.poll(() => words.deletedLeft()).toBe(0);
        await expect(words.userWords()).resolves.toEqual({ texts: [], revision: 2 });
        await expect(projects.untouchedWords(renamed.id)).resolves.toBe(1);
        await expect(sources.imported({ projectId: renamed.id, files: [] })).resolves.toEqual([]);
        await snapshots.create('import');
        await expect(readdir(path.join(dataDir, 'backups'))).resolves.toHaveLength(1);
    });

    it('reaches every method that arranges Sources', async ({ dataDir }) => {
        const { coverage, groups, projects, sources } = setup(dataDir).client.stores();
        const { id: projectId } = await projects.create({ name: 'Starfall' });
        const other = await projects.create({ name: 'Lyrics' });
        const spring = await groups.create({ projectId, name: '春' });
        const summer = await groups.create({ projectId, name: '夏' });
        await expect(coverage.ofGroup(summer.id)).resolves.toMatchObject({ words: 0 });
        const { id } = await sources.create(market(projectId));

        await groups.rename({ id: spring.id, name: '秋' });
        await groups.setCollapsed({ id: summer.id, collapsed: true });
        await groups.move({ id: summer.id, index: 0 });
        await sources.rename({ id, title: '夜の市場' });
        await sources.move({ id, groupId: spring.id, index: 0 });

        await expect(groups.list(projectId)).resolves.toEqual([
            { ...summer, collapsed: true },
            { ...spring, name: '秋' }
        ]);
        await expect(sources.list(projectId)).resolves.toMatchObject([
            { id, title: '夜の市場', groupId: spring.id }
        ]);
        await expect(sources.untouchedWords(id)).resolves.toBe(3);
        await expect(sources.outdated({ projectId, pipelineVersion: 9 })).resolves.toEqual([id]);
        await expect(sources.input(id)).resolves.toEqual(market(projectId).input);
        await sources.readAgain({ id, reading: market(projectId) });

        await groups.delete(spring.id);
        await sources.moveToProject({ id, projectId: other.id });
        await expect(sources.list(other.id)).resolves.toHaveLength(1);
        await sources.delete({ id, untouchedWords: true });
        await expect(sources.list(other.id)).resolves.toEqual([]);
        await expect(groups.list(projectId)).resolves.toHaveLength(1);
    });

    it('answers the calls made just before close', async ({ dataDir }) => {
        const { client } = setup(dataDir);
        const calls = [
            client.stores().projects.create({ name: 'Starfall' }),
            client.stores().projects.list()
        ];

        await client.close();

        await expect(Promise.all(calls)).resolves.toMatchObject([
            { name: 'Starfall' },
            [{ name: 'Starfall' }]
        ]);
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

    it('hands the input to the worker as it is, so that no thread walks a large one', async ({
        dataDir
    }) => {
        const { client, workers } = setup(dataDir, 'never');
        const input = { name: 'Starfall' };
        const posted: unknown[] = [];
        workers[0]!.postMessage = message => posted.push(message);

        const held = client.stores().projects.create(input);
        await expect.poll(() => posted).toHaveLength(1);

        // The same object, not an equal one: oRPC rebuilds what it serializes itself.
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the message format of oRPC.
        const { data } = posted[0] as { data: { p: { b: { json: { value: unknown } } } } };
        expect(data.p.b.json.value).toBe(input);

        workers[0]?.die();
        await expect(held).rejects.toThrow('storage.stopped');
    });

    it('gets the result from the worker as it is', async ({ dataDir }) => {
        const { client, workers } = setup(dataDir);
        const received: unknown[] = [];
        workers[0]!.on('message', message => {
            if (message.kind === 'call') {
                received.push(message.data);
            }
        });

        await client.stores().projects.list();

        // The serializer of oRPC would send a string.
        expect(received).toEqual([expect.any(Object)]);
    });

    it('lets a listener call a store and retry as soon as it hears that the open failed', async () => {
        const workers: EventEmitter[] = [];
        const posted: unknown[] = [];
        let early: Promise<unknown> | undefined;
        const client = createStorageClient({
            start() {
                const events = new EventEmitter();
                workers.push(events);

                return Object.assign(events, {
                    postMessage: (message: unknown) => posted.push(message)
                });
            },
            onState(state) {
                if (state.state === 'failed' && early === undefined) {
                    early = client.stores().projects.list();
                    client.retry();
                }
            },
            onLog: () => undefined,
            onError: () => undefined
        });

        workers[0]?.emit('message', {
            kind: 'state',
            state: { state: 'failed', code: 'storage.inUse' }
        });
        await expect(early).rejects.toThrow('storage.inUse');

        const held = client.stores().projects.list();
        await expect.poll(() => posted).toHaveLength(1);
        expect(workers).toHaveLength(2);
        workers[1]?.emit('exit');
        await expect(held).rejects.toThrow('storage.stopped');
    });

    it('takes no call after close', async ({ dataDir }) => {
        const { client } = setup(dataDir);

        await client.close();
        await client.close();

        await expect(client.stores().projects.list()).rejects.toThrow('storage.stopped');
    });
});
