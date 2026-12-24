import { randomUUID } from 'node:crypto';

import { MichigoError } from '@michigo/core';
import type { WordActionStep } from '@michigo/core/schemas';
import { createRouterClient } from '@orpc/server';
import { describe, expect, it, vi } from 'vitest';

import { createTestContext } from '../test/context';
import { router } from './index';

vi.mock('electron', () => ({ app: {}, clipboard: {}, ipcMain: { on: () => undefined } }));

/** A Project with one Source of `count` words, each once. */
async function setup(count: number) {
    const context = createTestContext();
    const stores = context.stores();
    const rpc = createRouterClient(router, { context });
    const { id } = await stores.projects.create({ name: 'Starfall' });
    const texts = Array.from({ length: count }, (_, at) => `語${at}`);

    await stores.sources.create({
        projectId: id,
        title: '朝',
        input: { content: '' },
        pipelineVersion: 1,
        userWordsRevision: 0,
        format: 'text',
        lines: [{ text: '', sentences: [{ offset: 0, text: '' }] }],
        words: texts.map(text => ({
            kind: 'lexeme',
            lexeme: text,
            lexemeReading: 'ゴ',
            spelling: text,
            spellingReading: 'ゴ',
            partOfSpeech: '名詞'
        })),
        occurrences: Int32Array.from(texts.flatMap((_, at) => [0, at, 1, at]))
    });
    const all = {
        view: { scope: { kind: 'project' as const, id }, known: 'all' as const },
        words: { except: [] }
    };
    const ids = texts.map((_, at) => at + 1);
    // Each test counts on the stores that the calls use.
    vi.spyOn(context, 'stores').mockReturnValue(stores);

    return { rpc, stores, all, ids, coverage: () => rpc.coverage.ofProject({ id }) };
}

const stepsOf = async (steps: AsyncIterable<WordActionStep>) => {
    const seen: WordActionStep[] = [];

    for await (const step of steps) {
        seen.push(step);
    }

    return seen;
};

describe('words.change', () => {
    it('marks the words of a view in several transactions', async () => {
        const { rpc, stores, all, ids, coverage } = await setup(120);
        const setKnown = vi.spyOn(stores.words, 'setKnown');
        await expect(rpc.words.preview({ kind: 'known', ...all })).resolves.toEqual(ids);

        const steps = await stepsOf(
            await rpc.words.change({ run: randomUUID(), kind: 'known', ids })
        );

        expect(steps[0]).toEqual({ done: 0, total: 120 });
        expect(steps.at(-1)).toEqual({ done: 120, total: 120 });
        expect(setKnown.mock.calls.map(([marked]) => marked.ids.length)).toEqual([50, 50, 20]);
        await expect(coverage()).resolves.toMatchObject({ knownWords: 120 });
        await expect(rpc.words.preview({ kind: 'known', ...all })).resolves.toEqual([]);
    });

    it('stops after the current words when the learner cancels', async () => {
        const { rpc, stores, ids, coverage } = await setup(120);
        const run = randomUUID();
        // The call inside goes to the store.
        vi.spyOn(stores.words, 'setKnown').mockImplementationOnce(async input => {
            await stores.words.setKnown(input);
            await rpc.words.stopChange({ run });
        });

        const steps = await stepsOf(await rpc.words.change({ run, kind: 'known', ids }));

        expect(steps.at(-1)).toEqual({ done: 50, total: 120 });
        await expect(coverage()).resolves.toMatchObject({ knownWords: 50 });
    });

    it('deletes words, and does not stop halfway', async () => {
        const { rpc, stores, coverage } = await setup(3);
        const run = randomUUID();
        // The clean-up takes a while.
        vi.spyOn(stores.words, 'deletedLeft').mockResolvedValueOnce(1).mockResolvedValueOnce(1);
        const steps = await rpc.words.change({ run, kind: 'delete', ids: [1, 3] });
        await expect(steps.next()).resolves.toMatchObject({ value: { done: 0, total: 1 } });
        await rpc.words.stopChange({ run });

        await expect(stepsOf(steps)).resolves.toEqual([
            { done: 0, total: 1 },
            { done: 0, total: 1 },
            { done: 1, total: 1 }
        ]);
        await expect(coverage()).resolves.toMatchObject({ words: 1 });
        await expect(rpc.words.get({ id: 1 })).rejects.toThrow('word.notFound');
    });

    it('fails when the counts could not be changed', async () => {
        const { rpc, stores } = await setup(3);
        vi.spyOn(stores.words, 'deletedLeft').mockRejectedValue(new MichigoError('storage.full'));
        const steps = await rpc.words.change({ run: randomUUID(), kind: 'delete', ids: [1] });

        await expect(stepsOf(steps)).rejects.toThrow('storage.full');
    });

    it.each([
        ['no word', { ids: [] }],
        ['an id that is no number', { ids: ['1'] }],
        ['an action that it does not know', { kind: 'forget' }],
        ['a run without an id', { run: 'first' }]
    ])('refuses %s', async (_, wrong) => {
        const { rpc } = await setup(1);
        const input = { run: randomUUID(), kind: 'delete' as const, ids: [1], ...wrong };

        await expect(
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a wrong input on purpose.
            rpc.words.change(input as { run: string; kind: 'delete'; ids: number[] })
        ).rejects.toThrow('Input validation failed');
    });
});
