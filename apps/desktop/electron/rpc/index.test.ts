import { MessageChannel, type MessagePort } from 'node:worker_threads';

import { MichigoError } from '@michigo/core';
import { DEFAULT_SETTINGS, PROJECT_NAME_MAX_LENGTH } from '@michigo/core/schemas';
import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/message-port';
import type { ContractRouterClient } from '@orpc/contract';
import { createRouterClient } from '@orpc/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { contract } from '../../shared/contract';
import { RPC_CONNECT } from '../../shared/ports';
import { createTestContext } from '../test/context';
import { captureLogs } from '../test/logs';
import { type MainErrors, createMainErrors } from './app';
import { registerRpc, router } from './index';

type Listener = (event: unknown) => void;

const listeners = new Map<string, Listener>();
// A test makes app.info fail by making this throw.
const getName = vi.hoisted(() => vi.fn<() => string>(() => 'Michigo'));

vi.mock('electron', () => ({
    app: { getName, getVersion: () => '1.0.0' },
    ipcMain: {
        on: (channel: string, listener: Listener) => listeners.set(channel, listener)
    }
}));

const rendererUrl = 'file:///app/dist/index.html';
const trustedFrame = { url: `${rendererUrl}#/projects` };
const evilFrame = { url: 'https://evil.example/' };

function setup(mainErrors: MainErrors = createMainErrors()) {
    const { lines, ...log } = captureLogs();
    const context = createTestContext({ log, mainErrors });

    listeners.clear();
    registerRpc(rendererUrl, context);

    const connect = (event: unknown) => {
        const listener = listeners.get(RPC_CONNECT);
        if (listener === undefined) {
            throw new Error(`no listener for ${RPC_CONNECT}`);
        }
        listener(event);
    };

    return { lines, connect, client: createRouterClient(router, { context }) };
}

// A client on a real port, as the page has, so errors cross serialized.
function connectPage(rpc: ReturnType<typeof setup>, ports: MessagePort[]) {
    const { port1, port2 } = new MessageChannel();
    ports.push(port1, port2);
    rpc.connect({ senderFrame: trustedFrame, ports: [port1] });

    const client: ContractRouterClient<typeof contract> = createORPCClient(
        new RPCLink({ port: port2 })
    );
    port2.start();

    return client;
}

describe('the oRPC router', () => {
    let rpc: ReturnType<typeof setup>;
    const ports: MessagePort[] = [];

    beforeEach(() => {
        getName.mockReset();
        rpc = setup();
    });

    afterEach(() => {
        for (const port of ports.splice(0)) {
            port.close();
        }
    });

    it('logs the start and the end of projects.create with one actionId and a durationMs', async () => {
        await rpc.client.projects.create({ name: 'Starfall' });

        const [start, end] = rpc.lines;
        expect(rpc.lines).toHaveLength(2);
        expect(start).toMatchObject({
            level: 'info',
            scope: 'ipc',
            event: 'ipc.start',
            channel: 'projects.create'
        });
        expect(end).toMatchObject({
            level: 'info',
            scope: 'ipc',
            event: 'ipc.end',
            channel: 'projects.create'
        });
        expect(typeof start?.['actionId']).toBe('string');
        expect(end?.['actionId']).toBe(start?.['actionId']);
        expect(typeof end?.['durationMs']).toBe('number');
        expect(JSON.stringify(rpc.lines)).not.toContain('Starfall');
    });

    it('applies a theme once it is saved, and refuses one it does not know', async () => {
        const applyTheme = vi.fn<(theme: string) => void>();
        const client = createRouterClient(router, { context: createTestContext({ applyTheme }) });

        await client.settings.set({ theme: 'dark' });
        await client.settings.set({});

        expect(applyTheme.mock.calls).toEqual([['dark']]);
        expect(await client.settings.get()).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' });
        await expect(
            // @ts-expect-error -- the page can send anything.
            client.settings.set({ theme: 'sepia' })
        ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    });

    it('leaves the theme as it is when it cannot be saved', async () => {
        const applyTheme = vi.fn<(theme: string) => void>();
        const context = createTestContext({ applyTheme });
        const { settings, ...others } = context.stores();
        const client = createRouterClient(router, {
            context: {
                ...context,
                stores: () => ({
                    ...others,
                    settings: { ...settings, set: () => Promise.reject(new Error('disk')) }
                })
            }
        });

        await expect(client.settings.set({ theme: 'dark' })).rejects.toThrow('disk');
        expect(applyTheme).not.toHaveBeenCalled();
    });

    it('hands the stores the actionId of the call, so their log lines join its own', async () => {
        const { lines, ...log } = captureLogs();
        const used: (string | undefined)[] = [];
        const context = createTestContext({ log });
        const client = createRouterClient(router, {
            context: {
                ...context,
                stores: actionId => {
                    used.push(actionId);

                    return context.stores(actionId);
                }
            }
        });

        await client.projects.create({ name: 'Starfall' });
        await client.projects.list();

        const started = lines.filter(line => line['event'] === 'ipc.start');
        expect(used).toEqual(started.map(line => line['actionId']));
        expect(new Set(used).size).toBe(2);
    });

    it('logs input that fails the schema at error with the zod issues, and still rejects', async () => {
        // @ts-expect-error: the renderer is untrusted, so the input may be anything.
        await expect(rpc.client.projects.create({ name: 42 })).rejects.toMatchObject({
            code: 'BAD_REQUEST'
        });

        expect(rpc.lines.at(-1)).toMatchObject({
            level: 'error',
            event: 'ipc.failed',
            channel: 'projects.create',
            error: { name: 'ZodError', issues: [{ path: 'name', code: 'invalid_type' }] }
        });
    });

    // The page is untrusted, so the router refuses what the schema does before the handler runs.
    it.each([
        ['a name of only spaces', { name: '   ' }],
        ['a name over the limit', { name: 'a'.repeat(PROJECT_NAME_MAX_LENGTH + 1) }],
        ['null', null],
        ['a bare string', 'Starfall']
    ])('refuses %s from the page and creates nothing', async (_case, input) => {
        const page = connectPage(rpc, ports);
        const before = (await page.projects.list()).length;

        // @ts-expect-error: the page may send anything.
        await expect(page.projects.create(input)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
        expect(await page.projects.list()).toHaveLength(before);
    });

    it.each([
        ['a name of only spaces', { name: '   ' }],
        ['a name over the limit', { name: 'a'.repeat(PROJECT_NAME_MAX_LENGTH + 1) }],
        ['an id that is no UUID', { id: 'starfall', name: 'Lantern' }]
    ])('refuses a rename with %s and changes nothing', async (_case, input) => {
        const page = connectPage(rpc, ports);
        const { id } = await page.projects.create({ name: 'Starfall' });

        await expect(page.projects.rename({ id, ...input })).rejects.toMatchObject({
            code: 'BAD_REQUEST'
        });
        expect(await page.projects.list()).toContainEqual(
            expect.objectContaining({ id, name: 'Starfall' })
        );
    });

    it('hands the handler the trimmed name, and ignores fields that main assigns', async () => {
        const page = connectPage(rpc, ports);
        const input = { name: '  Starfall  ', id: 'chosen-by-the-page', createdAt: 0 };

        const created = await page.projects.create(input);

        expect(created.name).toBe('Starfall');
        expect(created.id).not.toBe(input.id);
        expect(created.createdAt).toBeGreaterThan(0);
    });

    it('deletes the Project the page names, and refuses an id that main never makes', async () => {
        const page = connectPage(rpc, ports);
        const gone = await page.projects.create({ name: 'Starfall' });
        const kept = await page.projects.create({ name: 'Lyrics' });

        await expect(page.projects.delete({ id: "' OR 1=1" })).rejects.toMatchObject({
            code: 'BAD_REQUEST'
        });
        await expect(page.projects.untouchedWords({ id: gone.id })).resolves.toBe(0);
        await page.projects.delete({ id: gone.id, untouchedWords: true });

        expect(await page.projects.list()).toEqual([kept]);
    });

    it("serves the app's own page on the port it sends", async () => {
        const client = connectPage(rpc, ports);

        await expect(client.projects.list()).resolves.toEqual([]);
        expect(rpc.lines).toContainEqual(
            expect.objectContaining({ event: 'ipc.end', channel: 'projects.list' })
        );
    });

    it('sends createdAt across the port as integer epoch milliseconds', async () => {
        const client = connectPage(rpc, ports);
        const before = Temporal.Now.instant().epochMilliseconds;

        const created = await client.projects.create({ name: 'Starfall' });
        const listed = (await client.projects.list()).find(project => project.id === created.id);

        expect(Number.isInteger(listed?.createdAt)).toBe(true);
        expect(listed?.createdAt).toBe(created.createdAt);
        expect(created.createdAt).toBeGreaterThanOrEqual(before);
    });

    it('hands the page the code of a Michigo error', async () => {
        getName.mockImplementationOnce(() => {
            throw new MichigoError('anki.closed');
        });
        const page = connectPage(rpc, ports);

        await expect(page.app.info()).rejects.toMatchObject({
            code: 'anki.closed',
            message: 'anki.closed'
        });
        expect(rpc.lines.at(-1)).toMatchObject({
            event: 'ipc.failed',
            error: { name: 'MichigoError', message: 'anki.closed' }
        });
    });

    it('keeps the message of any other error in main', async () => {
        getName.mockImplementationOnce(() => {
            throw new Error('ENOENT: /home/learner/Starfall.srt');
        });
        const page = connectPage(rpc, ports);

        const error: unknown = await page.app.info().catch((caught: unknown) => caught);

        expect(error).toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
        expect(JSON.stringify(error)).not.toContain('Starfall');
        expect(String(error)).not.toContain('Starfall');
    });

    it('hands the page the code of a Michigo error from inside a stream', async () => {
        rpc = setup({
            report: () => undefined,
            async *subscribe() {
                yield 'main.uncaught';
                throw new MichigoError('anki.closed');
            }
        });
        const page = connectPage(rpc, ports);
        const codes: string[] = [];

        const failed: unknown = await (async () => {
            for await (const code of await page.app.errors()) {
                codes.push(code);
            }
        })().catch((caught: unknown) => caught);

        expect(codes).toEqual(['main.uncaught']);
        expect(failed).toMatchObject({ code: 'anki.closed', message: 'anki.closed' });
    });

    it('still ends the stream in main when the page cancels it', async () => {
        let ended = false;
        rpc = setup({
            report: () => undefined,
            async *subscribe(signal) {
                try {
                    yield 'main.uncaught';
                    await new Promise(resolve => signal?.addEventListener('abort', resolve));
                } finally {
                    ended = true;
                }
            }
        });
        const page = connectPage(rpc, ports);
        const controller = new AbortController();

        const stream = await page.app.errors(undefined, { signal: controller.signal });

        await expect(stream.next()).resolves.toEqual({ done: false, value: 'main.uncaught' });
        controller.abort();

        await expect.poll(() => ended).toBe(true);
    });

    it('closes the port of another page and warns once, however often it connects', () => {
        const port = { close: vi.fn<() => void>(), start: vi.fn<() => void>() };

        for (let i = 0; i < 3; i++) {
            rpc.connect({ senderFrame: evilFrame, ports: [port] });
        }

        expect(port.close).toHaveBeenCalledTimes(3);
        expect(port.start).not.toHaveBeenCalled();
        expect(rpc.lines).toEqual([
            expect.objectContaining({ level: 'warn', event: 'ipc.untrusted', channel: RPC_CONNECT })
        ]);
    });

    it('refuses a frame without a URL', () => {
        const port = { close: vi.fn<() => void>(), start: vi.fn<() => void>() };

        rpc.connect({ senderFrame: null, ports: [port] });

        expect(port.close).toHaveBeenCalledOnce();
    });
});
