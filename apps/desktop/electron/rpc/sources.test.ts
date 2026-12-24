import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { MichigoError } from '@michigo/core';
import { SOURCE_TEXT_MAX_LENGTH, parseLines } from '@michigo/core/schemas';
import { createRouterClient } from '@orpc/server';
import { describe, expect, it, vi } from 'vitest';

import { runReadSource } from '../read-source-words';
import { createTestContext } from '../test/context';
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
            pipelineVersion: 1,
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
