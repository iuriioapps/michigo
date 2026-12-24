import { readFileSync, readdirSync } from 'node:fs';
import process from 'node:process';

import { createRouterClient } from '@orpc/server';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { createStartup } from '../startup';
import { createTestContext } from '../test/context';
import { createMainErrors } from './app';
import { router } from './index';

const quit = vi.hoisted(() => vi.fn<() => void>());
const writeText = vi.hoisted(() => vi.fn<(text: string) => Promise<void>>());

vi.mock('electron', () => ({
    app: { getName: () => 'Michigo', getVersion: () => '1.0.0', quit },
    clipboard: { writeText },
    ipcMain: { on: () => undefined }
}));

const packages = new URL('../../../../packages/', import.meta.url);
const PackageSchema = z.object({ name: z.string(), version: z.string() });

describe('app.copyDiagnostics', () => {
    it('puts the versions and the last 200 log lines on the clipboard', async () => {
        const logTail = vi
            .fn<(count: number) => Promise<string[]>>()
            .mockResolvedValue(['{"event":"app.start"}']);
        const rpc = createRouterClient(router, { context: createTestContext({ logTail }) });

        await rpc.app.copyDiagnostics();

        expect(logTail).toHaveBeenCalledWith(200);
        const [text] = writeText.mock.lastCall ?? [];
        expect(text).toContain(`Michigo: 1.0.0\nSystem: ${process.platform}-${process.arch} `);
        expect(text).toContain('Tokenizer dictionary: not installed\n');
        expect(text).toContain('```json\n{"event":"app.start"}\n```');
    });

    it('still copies the versions when the log cannot be read, with the code only', async () => {
        const failure = Object.assign(new Error("EACCES, open '/home/hanako/michigo.log'"), {
            code: 'EACCES'
        });
        const rpc = createRouterClient(router, {
            context: createTestContext({ logTail: () => Promise.reject(failure) })
        });

        await rpc.app.copyDiagnostics();

        const [text] = writeText.mock.lastCall ?? [];
        expect(text).toContain('Michigo: 1.0.0');
        expect(text).toContain('Log: could not be read (EACCES)');
        expect(text).not.toContain('hanako');
    });
});

describe('app.info', () => {
    it('reports every domain package with the name and version of its package.json', async () => {
        const rpc = createRouterClient(router, {
            context: createTestContext()
        });
        // core and log are not modules: every app has them.
        const expected = readdirSync(packages)
            .filter(name => name !== 'core' && name !== 'log')
            .map(name =>
                PackageSchema.parse(
                    JSON.parse(readFileSync(new URL(`${name}/package.json`, packages), 'utf8'))
                )
            );

        const info = await rpc.app.info();

        expect(info).toMatchObject({ app: 'Michigo', version: '1.0.0' });
        expect(
            info.modules
                .map(({ name, version }) => ({ name, version }))
                .toSorted((a, b) => a.name.localeCompare(b.name))
        ).toEqual(expected.toSorted((a, b) => a.name.localeCompare(b.name)));
    });
});

describe('app.quit', () => {
    it('quits the app, not only the window', async () => {
        const rpc = createRouterClient(router, {
            context: createTestContext()
        });

        await rpc.app.quit();

        expect(quit).toHaveBeenCalledOnce();
    });
});

describe('app.startup', () => {
    it('hands a page the state now and each later one, and passes a retry on', async () => {
        const retry = vi.fn<() => void>();
        const startup = createStartup(retry);
        const rpc = createRouterClient(router, { context: createTestContext({ startup }) });
        startup.set({ state: 'failed', code: 'storage.inUse' });

        const states = await rpc.app.startup();
        await expect(states.next()).resolves.toMatchObject({
            value: { state: 'failed', code: 'storage.inUse' }
        });

        await rpc.app.retryStartup();
        expect(retry).toHaveBeenCalledOnce();

        startup.set({ state: 'opening' });
        startup.set({ state: 'ready' });
        await expect(states.next()).resolves.toMatchObject({ value: { state: 'opening' } });
        await expect(states.next()).resolves.toMatchObject({ value: { state: 'ready' } });
        await states.return(undefined);
    });
});

describe('main errors', () => {
    it('keeps a code reported while no page listens and hands it to the next page once', async () => {
        const errors = createMainErrors();
        errors.report('main.uncaught');

        const first = errors.subscribe();
        await expect(first.next()).resolves.toEqual({ done: false, value: 'main.uncaught' });
        await first.return(undefined);

        const second = errors.subscribe();
        errors.report('main.second');
        await expect(second.next()).resolves.toEqual({ done: false, value: 'main.second' });
        await second.return(undefined);
    });

    it('keeps only the last code reported while no page listens', async () => {
        const errors = createMainErrors();
        errors.report('main.first');
        errors.report('main.second');

        const page = errors.subscribe();
        await expect(page.next()).resolves.toEqual({ done: false, value: 'main.second' });

        const next = page.next();
        errors.report('main.third');
        await expect(next).resolves.toEqual({ done: false, value: 'main.third' });
        await page.return(undefined);
    });

    it('sends a code to every page that listens, and keeps none for later', async () => {
        const errors = createMainErrors();
        const a = errors.subscribe();
        const b = errors.subscribe();
        // Starts both generators, so their subscriptions exist before the report.
        const nextA = a.next();
        const nextB = b.next();

        errors.report('main.uncaught');

        await expect(nextA).resolves.toEqual({ done: false, value: 'main.uncaught' });
        await expect(nextB).resolves.toEqual({ done: false, value: 'main.uncaught' });
        await a.return(undefined);
        await b.return(undefined);

        const later = errors.subscribe();
        const nextLater = later.next();
        errors.report('main.later');
        await expect(nextLater).resolves.toEqual({ done: false, value: 'main.later' });
        await later.return(undefined);
    });

    it('stops listening when the page goes away', async () => {
        const errors = createMainErrors();
        const controller = new AbortController();
        const page = errors.subscribe(controller.signal);
        const next = page.next();

        controller.abort();
        await expect(next).rejects.toThrow('aborted');

        errors.report('main.uncaught');
        const reloaded = errors.subscribe();
        await expect(reloaded.next()).resolves.toEqual({ done: false, value: 'main.uncaught' });
        await reloaded.return(undefined);
    });
});
