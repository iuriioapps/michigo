import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { MichigoError } from '@michigo/core';
import { SOURCE_TEXT_MAX_LENGTH, parseLines } from '@michigo/core/schemas';
import { PIPELINE_VERSION } from '@michigo/source';
import { createRouterClient } from '@orpc/server';
import { describe, expect, it, vi } from 'vitest';

import { runReadSource } from '../read-source-words';
import { createTestContext } from '../test/context';
import type { RpcContext } from './base';
import { router } from './index';

vi.mock('electron', () => ({ app: {}, clipboard: {}, ipcMain: { on: () => undefined } }));

function setup() {
    const setUserWords = vi.fn<(words: readonly string[]) => void>();
    const context = createTestContext({
        tokenizer: {
            setUserWords,
            run: async input =>
                runReadSource(input, text => [
                    { kind: 'unrecognized', start: 0, length: text.length, joined: false }
                ])
        }
    });

    return { rpc: createRouterClient(router, { context }), context, setUserWords };
}

describe('sources.create', () => {
    it('reads a pasted text with the words of the learner and saves it', async () => {
        const { rpc, context, setUserWords } = setup();
        const { words, sources } = context.stores();
        vi.spyOn(words, 'userWords').mockResolvedValue({ texts: ['魔法使い'], revision: 1 });
        const save = vi.spyOn(sources, 'create');
        const project = await rpc.projects.create({ name: 'Starfall' });

        const source = await rpc.sources.create({
            projectId: project.id,
            title: ' 市場 ',
            text: '朝だ。'
        });

        expect(source).toMatchObject({ projectId: project.id, title: '市場', format: 'text' });
        expect(source.fileName).toBeUndefined();
        expect(setUserWords).toHaveBeenCalledWith(['魔法使い']);
        expect(save).toHaveBeenCalledWith(
            expect.objectContaining({
                words: [{ kind: 'unrecognized', text: '朝だ。', joined: false }],
                occurrences: Int32Array.of(0, 0, 3, 0)
            })
        );
        await expect(rpc.sources.list({ projectId: project.id })).resolves.toEqual([source]);
    });

    it('reads a Source back, and marks its words Known in main', async () => {
        const { rpc, context } = setup();
        const { projects, sources } = context.stores();
        const project = await projects.create({ name: 'Starfall' });
        const { id } = await sources.create({
            projectId: project.id,
            title: '朝',
            input: { content: '朝' },
            pipelineVersion: PIPELINE_VERSION,
            userWordsRevision: 0,
            format: 'text',
            lines: [{ text: '朝', sentences: [{ offset: 0, text: '朝' }] }],
            words: [
                {
                    kind: 'lexeme',
                    lexeme: '朝',
                    lexemeReading: 'アサ',
                    spelling: '朝',
                    spellingReading: 'アサ',
                    partOfSpeech: '名詞'
                }
            ],
            occurrences: Int32Array.of(0, 0, 1, 0)
        });

        const read = await rpc.sources.read({ id });
        await rpc.words.setKnown({ ids: [1], known: true });

        expect(parseLines(read)).toEqual([[['朝', [0, 1, 1, 1]]]]);
        await expect(rpc.coverage.ofSource({ id })).resolves.toMatchObject({ percent: 100 });
        await expect(rpc.coverage.ofProject({ id: project.id })).resolves.toMatchObject({
            percent: 100,
            sources: 1
        });
        await expect(rpc.coverage.inProject({ projectId: project.id })).resolves.toEqual([
            expect.objectContaining({ id, percent: 100, words: 1, gapWords: 0 })
        ]);
        await rpc.coverage.setOptions({ projectId: project.id, target: 80 });
        await expect(rpc.coverage.ofSource({ id })).resolves.toMatchObject({ target: 80 });
        await expect(rpc.words.knownIn({ sourceId: id })).resolves.toEqual([1]);
        await expect(rpc.words.get({ id: 1 })).resolves.toMatchObject({ known: true });
    });

    it('hands on the code when the text holds no Japanese', async () => {
        const { rpc } = setup();
        const project = await rpc.projects.create({ name: 'Starfall' });

        await expect(
            rpc.sources.create({ projectId: project.id, title: 'x', text: 'English' })
        ).rejects.toThrow('source.noJapanese');
    });

    it('saves a file under its name, and refuses one that Michigo does not read', async () => {
        const { rpc } = setup();
        const { id: projectId } = await rpc.projects.create({ name: 'Starfall' });
        const file = path.resolve(
            import.meta.dirname,
            '../../../../packages/source/src/text/fixtures/market.shift-jis.txt'
        );

        const source = await rpc.sources.addFile({ projectId, path: file });

        expect(source).toMatchObject({
            title: 'market.shift-jis',
            fileName: 'market.shift-jis.txt',
            format: 'text'
        });
        await expect(
            rpc.sources.addFile({ projectId, path: import.meta.filename })
        ).rejects.toThrow('source.format');
        await expect(rpc.sources.list({ projectId })).resolves.toEqual([source]);
    });

    it('saves nothing when the tokenizer stops', async () => {
        const { context } = setup();
        const create = vi.spyOn(context.stores().sources, 'create');
        const rpc = createRouterClient(router, {
            context: {
                ...context,
                tokenizer: {
                    setUserWords: () => undefined,
                    run: () => Promise.reject(new MichigoError('tokenizer.stopped'))
                }
            }
        });

        await expect(
            rpc.sources.create({ projectId: randomUUID(), title: 'x', text: '朝だ。' })
        ).rejects.toThrow('tokenizer.stopped');
        expect(create).not.toHaveBeenCalled();
    });

    it.each([
        ['a Project that is no id', { projectId: '1', title: 'x', text: '朝' }],
        ['a blank title', { projectId: randomUUID(), title: ' ', text: '朝' }],
        [
            'a text over the limit',
            { projectId: randomUUID(), title: 'x', text: 'あ'.repeat(SOURCE_TEXT_MAX_LENGTH + 1) }
        ]
    ])('refuses %s', async (_, input) => {
        await expect(setup().rpc.sources.create(input)).rejects.toThrow('Input validation failed');
    });
});

describe('groups', () => {
    it('hold Sources, which can move, be renamed and be deleted', async () => {
        const { rpc } = setup();
        const project = await rpc.projects.create({ name: 'Starfall' });
        const other = await rpc.projects.create({ name: 'Moonrise' });
        const place = { projectId: project.id };
        const spring = await rpc.groups.create({ ...place, name: ' 春 ' });
        const summer = await rpc.groups.create({ ...place, name: '夏' });
        const morning = await rpc.sources.create({ ...place, title: '朝', text: '朝' });
        const night = await rpc.sources.create({ ...place, title: '夜', text: '夜' });

        await rpc.groups.move({ id: summer.id, index: 0 });
        await rpc.groups.rename({ id: summer.id, name: '秋' });
        await rpc.groups.setCollapsed({ id: summer.id, collapsed: true });
        await rpc.sources.move({ id: morning.id, groupId: spring.id, index: 0 });
        await rpc.sources.move({ id: night.id, groupId: spring.id, index: 0 });
        await rpc.sources.rename({ id: night.id, title: '夜中' });
        await expect(rpc.groups.list(place)).resolves.toEqual([
            { id: summer.id, name: '秋', collapsed: true },
            { id: spring.id, name: '春', collapsed: false }
        ]);
        await expect(rpc.sources.list(place)).resolves.toMatchObject([
            { title: '夜中', groupId: spring.id },
            { title: '朝', groupId: spring.id }
        ]);

        await expect(rpc.sources.untouchedWords({ id: morning.id })).resolves.toBe(0);
        await rpc.sources.moveToProject({ id: morning.id, projectId: other.id });
        await rpc.sources.delete({ id: night.id });
        await rpc.groups.delete({ id: spring.id });
        await expect(rpc.sources.list(place)).resolves.toEqual([]);
        await expect(rpc.groups.list(place)).resolves.toHaveLength(1);
        await expect(rpc.sources.list({ projectId: other.id })).resolves.toMatchObject([
            { id: morning.id }
        ]);
    });

    it.each([
        ['a name without anything to see', (id: string) => ({ projectId: id, name: '\u200b ' })],
        ['a Project id that is none', () => ({ projectId: '1', name: '春' })]
    ])('refuse %s', async (_, input) => {
        const { rpc } = setup();
        const { id } = await rpc.projects.create({ name: 'Starfall' });

        await expect(rpc.groups.create(input(id))).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    });

    it.each([-1, 0.5, Number.NaN])('refuse a place of %d', async index => {
        const { rpc } = setup();
        const { id } = await rpc.projects.create({ name: 'Starfall' });

        await expect(rpc.groups.move({ id, index })).rejects.toMatchObject({
            code: 'BAD_REQUEST'
        });
        await expect(rpc.sources.move({ id, groupId: null, index })).rejects.toMatchObject({
            code: 'BAD_REQUEST'
        });
    });
});

/** Three Sources that the current pipeline reads as 朝, and an older one read as nothing. */
async function outdated() {
    const { rpc, context } = setup();
    const { projects, sources } = context.stores();
    const { id: projectId } = await projects.create({ name: 'Starfall' });
    const ids = [];
    for (const title of ['1', '2', '3']) {
        const { id } = await sources.create({
            projectId,
            title,
            input: { content: '朝' },
            pipelineVersion: PIPELINE_VERSION - 1,
            userWordsRevision: 0,
            format: 'text',
            lines: [],
            words: [],
            occurrences: new Int32Array()
        });
        ids.push(id);
    }
    const again = vi.spyOn(sources, 'readAgain');

    return { rpc, context, sources, projectId, ids, again };
}

const collect = async <Step>(steps: AsyncIterable<Step>) => {
    const all: Step[] = [];
    for await (const step of steps) {
        all.push(step);
    }

    return all;
};

describe('an outdated Source', () => {
    it('is read again when its page asks, once for two pages', async () => {
        const { rpc, ids, again } = await outdated();
        const id = ids[0] ?? '';
        const refresh = async () => collect(await rpc.sources.refresh({ id, run: randomUUID() }));

        await expect(Promise.all([refresh(), refresh()])).resolves.toHaveLength(2);
        await expect(refresh()).resolves.toEqual([]);

        expect(parseLines(await rpc.sources.read({ id }))).toHaveLength(1);
        expect(again).toHaveBeenCalledOnce();
    });

    it('gets a word that the learner made while it was read', async () => {
        let userWords: readonly string[] = [];
        const { promise: held, resolve: release } = Promise.withResolvers<undefined>();
        const run = vi.fn<RpcContext['tokenizer']['run']>(async input => {
            const known = userWords;

            if (run.mock.calls.length === 2) {
                await held;
            }

            // One piece for each character.
            return runReadSource(input, text =>
                Array.from(text, (piece, start) =>
                    known.includes(piece)
                        ? { kind: 'userWord', start, length: 1 }
                        : { kind: 'unrecognized', start, length: 1, joined: false }
                )
            );
        });
        const context = createTestContext({
            tokenizer: {
                run,
                setUserWords: words => {
                    userWords = words;
                }
            }
        });
        const rpc = createRouterClient(router, { context });
        const { id: projectId } = await rpc.projects.create({ name: 'Starfall' });
        const { id } = await rpc.sources.create({ projectId, title: '本', text: '朝夜' });
        const refresh = async () => collect(await rpc.sources.refresh({ id, run: randomUUID() }));

        const morning = await rpc.words.make({ kind: 'promoted', text: '朝', reading: '' });
        const first = refresh();
        await expect.poll(() => run.mock.calls.length).toBe(2);
        const night = await rpc.words.make({ kind: 'promoted', text: '夜', reading: 'よる' });
        const others = [refresh(), refresh()];
        release(undefined);
        await Promise.all([first, ...others]);

        const [[[, words] = []] = []] = parseLines(await rpc.sources.read({ id }));
        expect([words?.[2], words?.[6]]).toEqual([morning, night]);
        // The two that came meanwhile share one run.
        expect(run).toHaveBeenCalledTimes(3);
        await rpc.words.edit({ id: night, reading: 'ヨル' });
        await expect(rpc.words.get({ id: night })).resolves.toMatchObject({
            spellings: [{ text: '夜', reading: 'ヨル' }]
        });
    });

    it('stays as it was when that fails', async () => {
        const { rpc, context, ids, sources } = await outdated();
        const id = ids[0] ?? '';
        vi.spyOn(sources, 'readAgain').mockRejectedValueOnce(new Error('朝 on the disk'));
        const warn = vi.spyOn(context.log.main, 'warn');

        const steps = await collect(await rpc.sources.refresh({ id, run: randomUUID() }));

        expect(steps.at(-1)).toMatchObject({ id, code: 'source.readAgain.failed' });
        expect(parseLines(await rpc.sources.read({ id }))).toEqual([]);
        expect(JSON.stringify(warn.mock.calls)).not.toContain('朝');
    });

    it('is read again when its Project opens, and the others go on after a failure', async () => {
        const { rpc, projectId, ids, sources } = await outdated();
        vi.spyOn(sources, 'readAgain').mockRejectedValueOnce(new MichigoError('storage.busy'));

        const steps = await collect(await rpc.sources.refresh({ projectId, run: randomUUID() }));

        expect(steps).toEqual([
            { done: 0, total: 3 },
            { id: ids[0], done: 1, total: 3, code: 'storage.busy' },
            { id: ids[1], done: 2, total: 3 },
            { id: ids[2], done: 3, total: 3 }
        ]);
        await expect(
            collect(await rpc.sources.refresh({ projectId, run: randomUUID() }))
        ).resolves.toHaveLength(2);
        await expect(
            collect(await rpc.sources.refresh({ projectId, run: randomUUID() }))
        ).resolves.toEqual([]);
    });

    it('waits for the next visit when the learner leaves the Project', async () => {
        const { rpc, projectId, again } = await outdated();

        for await (const { done } of await rpc.sources.refresh({ projectId, run: randomUUID() })) {
            if (done === 1) {
                break;
            }
        }

        expect(again).toHaveBeenCalledOnce();
    });

    it('names the Source that was being read when the learner stopped it', async () => {
        const { rpc, projectId, ids, again } = await outdated();
        const run = randomUUID();
        again.mockImplementationOnce(() => rpc.sources.stopRefresh({ run }));

        await expect(collect(await rpc.sources.refresh({ projectId, run }))).resolves.toEqual([
            { done: 0, total: 3 },
            { id: ids[0], done: 1, total: 3 }
        ]);
    });

    it('logs a refresh that cannot start', async () => {
        const { rpc, context, projectId, sources } = await outdated();
        vi.spyOn(sources, 'outdated').mockRejectedValue(new MichigoError('storage.busy'));
        const error = vi.spyOn(context.log.main, 'error');

        const refresh = async () =>
            collect(await rpc.sources.refresh({ projectId, run: randomUUID() }));

        await expect(refresh()).rejects.toMatchObject({ code: 'storage.busy' });
        expect(error.mock.calls.map(([, event]) => event)).toContain('source.refresh.failed');
    });
});
