import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';

import type { BatchPlan } from '@michigo/core/schemas';
import { createRouterClient } from '@orpc/server';
import { describe, expect, it as base, vi } from 'vitest';

import { runReadSource } from '../read-source-words';
import { createTestContext } from '../test/context';
import { router } from './index';

vi.mock('electron', () => ({ app: {}, clipboard: {}, ipcMain: { on: () => undefined } }));

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dir', async ({}, { onCleanup }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-import-'));
    onCleanup(() => rm(dir, { recursive: true, force: true }));
    await mkdir(path.join(dir, '春'));
    await writeFile(path.join(dir, '1.txt'), '朝');
    await writeFile(path.join(dir, '春', '2.txt'), '昼');
    await writeFile(path.join(dir, '春', '3.txt'), '夜');

    return dir;
});

async function setup(dir: string) {
    const context = createTestContext({
        tokenizer: {
            setUserWords: () => undefined,
            run: async input =>
                runReadSource(input, text => [
                    { kind: 'unrecognized', start: 0, length: text.length, joined: false }
                ])
        }
    });
    const rpc = createRouterClient(router, { context });
    const { id: projectId } = await rpc.projects.create({ name: 'Starfall' });
    const place = { projectId, paths: [dir] };
    const plan = async () => {
        let last: { plan: BatchPlan; imported: string[] } | undefined;
        for await (const step of await rpc.imports.plan(place)) {
            last = step.kind === 'plan' ? step : last;
        }

        return last!;
    };
    const titles = async (groupId?: string) =>
        (await rpc.sources.list({ projectId }))
            .filter(source => source.groupId === groupId)
            .map(({ title }) => title);

    return { context, rpc, projectId, place, plan, titles };
}

describe('imports', () => {
    it('makes a Snapshot, and then a Source of each file in the group of its folder', async ({
        dir
    }) => {
        const { context, rpc, projectId, place, plan, titles } = await setup(dir);
        const { snapshots, sources } = context.stores();
        const snapshot = vi.spyOn(snapshots, 'create');
        const save = vi.spyOn(sources, 'create');
        const { plan: planned, imported } = await plan();
        expect(imported).toEqual([]);

        const steps = [];
        for await (const step of await rpc.imports.run({
            ...place,
            id: randomUUID(),
            files: planned.files
        })) {
            steps.push(step);
        }

        expect(steps).toEqual(planned.files.map(({ id }) => ({ id })));
        const [group, ...others] = await rpc.groups.list({ projectId });
        expect(group?.name).toBe('春');
        expect(others).toEqual([]);
        await expect(titles()).resolves.toEqual(['1']);
        await expect(titles(group?.id)).resolves.toEqual(['2', '3']);
        expect(snapshot).toHaveBeenCalledExactlyOnceWith('import');
        expect(snapshot.mock.invocationCallOrder[0]).toBeLessThan(
            save.mock.invocationCallOrder[0] ?? 0
        );

        // The bytes are in the Project now, and the group is used again.
        await writeFile(path.join(dir, '春', '4.txt'), '雪');
        const again = await plan();
        expect(again.imported.toSorted()).toEqual(planned.files.map(({ hash }) => hash).toSorted());
        for await (const _ of await rpc.imports.run({
            ...place,
            id: randomUUID(),
            files: again.plan.files.filter(({ title }) => title === '4')
        })) {
            // Only its end matters.
        }
        await expect(titles(group?.id)).resolves.toEqual(['2', '3', '4']);
        await expect(rpc.groups.list({ projectId })).resolves.toHaveLength(1);
    });

    it('puts every file into the group where the import started', async ({ dir }) => {
        const { rpc, projectId, place, plan, titles } = await setup(dir);
        const { id: groupId } = await rpc.groups.create({ projectId, name: '夏' });

        for await (const _ of await rpc.imports.run({
            ...place,
            groupId,
            id: randomUUID(),
            files: (await plan()).plan.files
        })) {
            // Only its end matters.
        }

        await expect(titles(groupId)).resolves.toEqual(['1', '2', '3']);
        await expect(rpc.groups.list({ projectId })).resolves.toHaveLength(1);
    });

    it('goes on after a file that fails, and names the code', async ({ dir }) => {
        const { context, rpc, place, plan, titles } = await setup(dir);
        const { files } = (await plan()).plan;
        await writeFile(path.join(dir, '1.txt'), '変');
        vi.spyOn(context.stores().sources, 'create').mockRejectedValueOnce(new Error('disk'));

        const codes = [];
        for await (const { code } of await rpc.imports.run({ ...place, id: randomUUID(), files })) {
            codes.push(code);
        }

        expect(codes).toEqual(['source.changed', 'import.failed', undefined]);
        await expect(titles()).resolves.toEqual([]);
    });

    it('stops after the file that it reads when the page cancels, and keeps it', async ({
        dir
    }) => {
        const { rpc, projectId, place, plan } = await setup(dir);
        const id = randomUUID();
        const steps = [];

        for await (const step of await rpc.imports.run({
            ...place,
            id,
            files: (await plan()).plan.files
        })) {
            steps.push(step);
            await rpc.imports.cancel({ id });
        }
        await rpc.imports.cancel({ id });

        expect(steps).toHaveLength(1);
        await expect(rpc.sources.list({ projectId })).resolves.toHaveLength(1);
    });

    it('ends a read that hangs when the page cancels or goes away', async ({ dir }) => {
        const { context, rpc, place, plan } = await setup(dir);
        const { files } = (await plan()).plan;
        const id = randomUUID();
        context.batch.read = async function* (_paths, _chosen, signal) {
            await setTimeout(60_000, undefined, { signal });
            yield { id: '', code: 'source.unreadable' };
        };

        const canceled = (await rpc.imports.run({ ...place, id, files })).next();
        await setTimeout(20);
        await rpc.imports.cancel({ id });
        await expect(canceled).resolves.toMatchObject({ done: true });

        const page = new AbortController();
        const run = await rpc.imports.run(
            { ...place, id: randomUUID(), files },
            { signal: page.signal }
        );
        const left = run.next();
        await setTimeout(20);
        page.abort();
        await expect(left).resolves.toMatchObject({ done: true });
    });

    it('leaves no group without a Source, and takes one run at a time', async ({ dir }) => {
        const { context, rpc, projectId, place, plan } = await setup(dir);
        const { files } = (await plan()).plan;
        vi.spyOn(context.stores().sources, 'create').mockRejectedValue(new Error('disk'));

        for await (const _ of await rpc.imports.run({ ...place, id: randomUUID(), files })) {
            const second = await rpc.imports.run({ ...place, id: randomUUID(), files });
            await expect(second.next()).rejects.toThrow('import.running');
        }

        await expect(rpc.groups.list({ projectId })).resolves.toEqual([]);
    });

    it('logs a run and a plan that fail as failed', async ({ dir }) => {
        const { context, rpc, place, plan } = await setup(dir);
        const { files } = (await plan()).plan;
        const error = vi.spyOn(context.log.main, 'error');
        const cause = new Error('worker died');
        // oxlint-disable-next-line require-yield -- it fails before its first file.
        context.batch.read = async function* () {
            throw cause;
        };
        // oxlint-disable-next-line require-yield -- it fails before its first step.
        context.batch.plan = async function* () {
            throw cause;
        };

        const run = await rpc.imports.run({ ...place, id: randomUUID(), files });
        await expect(run.next()).rejects.toThrow('worker died');
        await expect(plan()).rejects.toThrow('worker died');

        expect(error.mock.calls.map(([, event, , failure]) => [event, failure])).toEqual([
            ['import.failed', cause],
            ['import.plan.failed', cause]
        ]);
    });

    it('imports nothing when the Snapshot fails', async ({ dir }) => {
        const { context, rpc, projectId, place, plan } = await setup(dir);
        const { files } = (await plan()).plan;
        vi.spyOn(context.stores().snapshots, 'create').mockRejectedValue(new Error('full'));

        const run = await rpc.imports.run({ ...place, id: randomUUID(), files });
        await expect(run.next()).rejects.toThrow('full');

        await expect(rpc.sources.list({ projectId })).resolves.toEqual([]);
    });

    it.each([
        ['no path', { paths: [] }],
        ['too many paths', { paths: Array<string>(10_001).fill('/a') }],
        ['no file', { files: [] }],
        ['a run without an id', { id: '1' }],
        ['a group id that is none', { groupId: '1' }]
    ])('refuse %s', async (_, wrong) => {
        const { rpc, place } = await setup('/a');

        await expect(
            rpc.imports.run({
                ...place,
                id: randomUUID(),
                files: [{ id: '0', hash: '' }],
                ...wrong
            })
        ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    });
});
