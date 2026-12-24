import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { type RequestListener, createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { zstdCompressSync } from 'node:zlib';

import type { TokenizerState } from '@michigo/core/schemas';
import { packTar } from 'modern-tar';
import { describe, expect, it as base, onTestFinished } from 'vitest';

import { captureLogs } from './test/logs';
import { type TokenizerSetupOptions, createTokenizerSetup, secondsLeft } from './tokenizer-setup';

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dataDir', async ({}, { onCleanup }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-setup-'));
    onCleanup(() => rm(dir, { recursive: true, force: true }));

    return dir;
});

const content = zstdCompressSync(
    await packTar([{ header: { name: './dict.words', size: 5 }, body: 'words' }])
);
const archive = {
    size: content.length,
    unpackedSize: 5,
    sha256: createHash('sha256').update(content).digest('hex')
};

async function serve(listener: RequestListener): Promise<string> {
    const server = createServer(listener);
    await new Promise<void>(resolve => {
        server.listen(0, '127.0.0.1', resolve);
    });
    onTestFinished(() => {
        server.closeAllConnections();
        server.close();
    });
    const address = server.address();

    return `http://127.0.0.1:${String(Object(address).port)}/`;
}

/** Runs a setup, and keeps every state that a page would see. */
function setup(dataDir: string, overrides: Partial<TokenizerSetupOptions> = {}) {
    const { lines, main } = captureLogs();
    const tokenizer = createTokenizerSetup({
        dataDir,
        build: { name: 'new', archive },
        urls: async () => ['http://127.0.0.1:1/'],
        fetch,
        log: main,
        ...overrides
    });
    const states: TokenizerState[] = [];
    void (async () => {
        for await (const state of tokenizer.subscribe()) {
            states.push(state);
        }
    })();

    return { ...tokenizer, states, lines };
}

async function keepArchive(dataDir: string, data: Buffer | string, { sha256 } = archive) {
    const dir = path.join(dataDir, 'downloads/tokenizer');
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, `${sha256}.tar.zst`), data);
}

const folders = async (dataDir: string) => readdir(path.join(dataDir, 'tokenizer'));

describe('secondsLeft', () => {
    it('counts only what this attempt downloaded, and waits until it can tell', () => {
        const first = { bytes: 100, at: 0 };

        expect(secondsLeft(first, 200, 400, 1999)).toBeUndefined();
        expect(secondsLeft(first, 100, 400, 9000)).toBeUndefined();
        expect(secondsLeft(first, 200, 400, 2000)).toBe(4);
    });
});

describe('createTokenizerSetup', () => {
    it('downloads and installs the dictionary, and keeps no archive', async ({ dataDir }) => {
        const url = await serve((_request, response) => response.end(content));
        const { start, installed, states, lines } = setup(dataDir, { urls: async () => [url] });

        // A second call joins the first.
        await Promise.all([start(), start()]);

        await expect.poll(() => states.at(-1)).toEqual({ state: 'ready' });
        const names = states.map(({ state }) => state);
        expect([...new Set(names)]).toEqual(['checking', 'downloading', 'installing', 'ready']);
        expect(states).toContainEqual({
            state: 'installing',
            update: false,
            doneBytes: 0,
            totalBytes: archive.unpackedSize
        });
        expect(installed()).toBe('new');
        await expect(folders(dataDir)).resolves.toEqual(['new']);
        await expect(readdir(path.join(dataDir, 'downloads'))).resolves.toEqual([]);
        const events = lines.filter(({ event }) => String(event).endsWith('.end'));
        expect(events.map(({ event }) => event)).toEqual(['download.end', 'tokenizer.install.end']);
        expect(new Set(events.map(({ actionId }) => actionId)).size).toBe(1);
        expect(events[0]?.['actionId']).toEqual(expect.any(String));
    });

    it('asks for nothing when the build is there, or when no archive is known', async ({
        dataDir
    }) => {
        const unknown = setup(dataDir, { build: { name: 'new' } });
        await unknown.start();
        expect(unknown.installed()).toBeUndefined();
        await expect.poll(() => unknown.states.at(-1)).toEqual({ state: 'ready' });

        await mkdir(path.join(dataDir, 'tokenizer/new'), { recursive: true });
        const there = setup(dataDir);
        await there.start();
        expect(there.installed()).toBe('new');
        await expect.poll(() => there.states.at(-1)).toEqual({ state: 'ready' });
    });

    it('replaces an older build, and a retry after a failure completes', async ({ dataDir }) => {
        await mkdir(path.join(dataDir, 'tokenizer/old'), { recursive: true });
        await mkdir(path.join(dataDir, 'tokenizer/tmp-1'));
        const url = await serve((_request, response) => response.end(content));
        let online = false;
        const { start, states } = setup(dataDir, {
            urls: async () => [online ? url : 'http://127.0.0.1:1/']
        });

        await start();
        await expect
            .poll(() => states.at(-1))
            .toEqual({
                state: 'failed',
                code: 'download.noConnection',
                update: true,
                doneBytes: 0,
                totalBytes: archive.size
            });
        await expect(folders(dataDir)).resolves.toEqual(['old']);

        online = true;
        await start();
        await expect.poll(() => states.at(-1)).toEqual({ state: 'ready' });
        await expect(folders(dataDir)).resolves.toEqual(['new']);
    });

    it('keeps the bytes of a stopped download, also for a later failure', async ({ dataDir }) => {
        const url = await serve((_request, response) => {
            response.writeHead(200, { 'content-length': content.length });
            response.write(content.subarray(0, 20));
        });
        const first = setup(dataDir, { urls: async () => [url] });
        const started = first.start();
        await expect
            .poll(async () => readdir(path.join(dataDir, 'downloads/tokenizer')).catch(() => []))
            .toHaveLength(1);
        await expect.poll(() => first.states.length).toBeGreaterThan(2);
        await first.stop();
        await started;
        expect(first.states.map(({ state }) => state)).not.toContain('failed');
        expect(first.lines.at(-1)).toMatchObject({ event: 'tokenizer.install.stopped' });

        const second = setup(dataDir);
        await second.start();

        await expect.poll(() => second.states.at(-1)).toMatchObject({ state: 'failed' });
        // From the first state on, so the page never falls back to 0.
        const bytes = second.states.flatMap(state =>
            'doneBytes' in state ? [state.doneBytes] : []
        );
        expect(new Set(bytes)).toEqual(new Set([20]));
    });

    it('unpacks a whole archive that a killed app left, without a host', async ({ dataDir }) => {
        await keepArchive(dataDir, content);

        const { start, installed } = setup(dataDir);
        await start();

        expect(installed()).toBe('new');
    });

    it('drops an archive that does not unpack', async ({ dataDir }) => {
        await keepArchive(dataDir, 'broken');

        const { start, states } = setup(dataDir);
        await start();

        await expect
            .poll(() => states.at(-1))
            .toMatchObject({ state: 'failed', code: 'tokenizer.badArchive', doneBytes: 0 });
        await expect(readdir(path.join(dataDir, 'downloads'))).resolves.toEqual([]);
    });

    it('says how much space it needs and how much there is', async ({ dataDir }) => {
        const unpackedSize = 10 ** 15;
        const { start, states } = setup(dataDir, {
            build: { name: 'new', archive: { ...archive, unpackedSize } }
        });
        await start();

        await expect
            .poll(() => states.at(-1))
            .toMatchObject({
                code: 'download.noSpace',
                disk: { neededBytes: archive.size + unpackedSize, freeBytes: expect.any(Number) }
            });
    });

    it('does not unpack a kept archive onto a disk without the space', async ({ dataDir }) => {
        await keepArchive(dataDir, content);
        const unpackedSize = 10 ** 15;
        const { start, states } = setup(dataDir, {
            build: { name: 'new', archive: { ...archive, unpackedSize } }
        });
        await start();

        await expect
            .poll(() => states.at(-1))
            .toMatchObject({
                code: 'download.noSpace',
                doneBytes: archive.size,
                disk: { neededBytes: unpackedSize }
            });
        expect(states.map(({ state }) => state)).not.toContain('installing');
    });

    it('takes no archive with another hash, and deletes it', async ({ dataDir }) => {
        await keepArchive(dataDir, content, { ...archive, sha256: 'b'.repeat(64) });
        const { start, states } = setup(dataDir);
        await start();

        await expect
            .poll(() => states.at(-1))
            .toMatchObject({ code: 'download.noConnection', doneBytes: 0 });
        await expect(readdir(path.join(dataDir, 'downloads/tokenizer'))).resolves.toEqual([]);
    });

    it('deletes what an interrupted cleanup left beside the installed build', async ({
        dataDir
    }) => {
        await Promise.all(
            ['new', 'old', 'tmp-1'].map(async name =>
                mkdir(path.join(dataDir, 'tokenizer', name), { recursive: true })
            )
        );
        await keepArchive(dataDir, content);

        await setup(dataDir).start();

        await expect(folders(dataDir)).resolves.toEqual(['new']);
        await expect(readdir(path.join(dataDir, 'downloads'))).resolves.toEqual([]);
    });

    it('stops while it waits for the addresses', async ({ dataDir }) => {
        const asked = Promise.withResolvers<void>();
        const { start, stop } = setup(dataDir, {
            urls: async (_archive, _log, signal) =>
                new Promise((_resolve, reject) => {
                    asked.resolve();
                    signal.addEventListener('abort', () => {
                        reject(new Error('stopped'));
                    });
                })
        });
        const started = start();
        await asked.promise;

        await stop();

        await expect(started).resolves.toBeUndefined();
    });

    it('says so when it cannot read its folder, before any download', async ({ dataDir }) => {
        await writeFile(path.join(dataDir, 'tokenizer'), 'a file');
        const { start, states } = setup(dataDir);
        await start();

        await expect
            .poll(() => states.at(-1))
            .toMatchObject({ state: 'failed', code: 'download.notSaved' });
    });
});
