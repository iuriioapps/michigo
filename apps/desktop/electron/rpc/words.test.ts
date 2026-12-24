import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { MichigoError } from '@michigo/core';
import type { WordActionStep } from '@michigo/core/schemas';
import { createRouterClient } from '@orpc/server';
import { describe, expect, it as base, vi } from 'vitest';

import { runReadSource } from '../read-source-words';
import { createTestContext } from '../test/context';
import { router } from './index';

const electron = vi.hoisted(() => ({
    showSaveDialog: vi.fn<() => Promise<{ canceled: boolean; filePath: string }>>(),
    getFocusedWindow: vi.fn<() => object | null>(() => null)
}));

vi.mock('electron', () => ({
    app: {},
    clipboard: {},
    dialog: { showSaveDialog: electron.showSaveDialog },
    BrowserWindow: { getFocusedWindow: electron.getFocusedWindow },
    ipcMain: { on: () => undefined }
}));

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('folder', async ({}, { onCleanup }) => {
    const folder = await mkdtemp(join(tmpdir(), 'michigo-'));
    onCleanup(() => rm(folder, { recursive: true, force: true }));

    return folder;
});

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

describe('words.export', () => {
    const sort = { by: 'occurrences', desc: true } as const;

    it('writes the words of the view where the learner says', async ({ folder }) => {
        const { rpc, all } = await setup(2);
        const filePath = join(folder, 'words.csv');
        electron.showSaveDialog.mockResolvedValue({ canceled: false, filePath });

        await expect(
            rpc.words.export({ ...all.view, search: '語1', sort, name: 'あ/い: う' })
        ).resolves.toEqual({ count: 1 });

        await expect(readFile(filePath, 'utf8')).resolves.toMatch(
            /^\uFEFFWord,Reading,.*,Occurrences\r\n語1,ご,No,,,,名詞,,,1\r\n$/
        );
        expect(electron.showSaveDialog).toHaveBeenLastCalledWith({
            defaultPath: 'あ_い_ う.csv',
            filters: [{ name: 'CSV', extensions: ['csv'] }],
            properties: ['showOverwriteConfirmation']
        });
    });

    it('reads nothing when the learner cancels, on the window that asked', async () => {
        const { rpc, all, stores } = await setup(1);
        const exportCsv = vi.spyOn(stores.words, 'exportCsv');
        const window = { id: 1 };
        electron.getFocusedWindow.mockReturnValueOnce(window);
        electron.showSaveDialog.mockResolvedValue({ canceled: true, filePath: '' });

        await expect(
            rpc.words.export({ ...all.view, sort, name: '語'.repeat(200) })
        ).resolves.toBeNull();

        expect(exportCsv).not.toHaveBeenCalled();
        expect(electron.showSaveDialog).toHaveBeenLastCalledWith(
            window,
            expect.objectContaining({ defaultPath: `${'語'.repeat(80)}.csv` })
        );
    });

    it('fails with a code when the file cannot be written', async ({ folder }) => {
        const { rpc, all } = await setup(1);
        // A folder.
        electron.showSaveDialog.mockResolvedValue({ canceled: false, filePath: folder });

        await expect(rpc.words.export({ ...all.view, sort, name: 'a' })).rejects.toMatchObject({
            code: 'words.export'
        });
        await expect(readdir(join(folder, '..'))).resolves.not.toContain(
            `${basename(folder)}.partial`
        );
    });

    it('keeps the file that was there when the new one cannot be written', async ({ folder }) => {
        const { rpc, all } = await setup(1);
        const filePath = join(folder, 'words.csv');
        await writeFile(filePath, 'old');
        // Nothing can be written there.
        await mkdir(`${filePath}.partial`);
        electron.showSaveDialog.mockResolvedValue({ canceled: false, filePath });

        await expect(rpc.words.export({ ...all.view, sort, name: 'a' })).rejects.toMatchObject({
            code: 'words.export'
        });
        await expect(readFile(filePath, 'utf8')).resolves.toBe('old');
    });

    it.each([
        ['CON', '_CON.csv'],
        ['nul.txt', '_nul.txt.csv'],
        ['.hidden', '_.hidden.csv'],
        ['Contact', 'Contact.csv']
    ])('suggests for %s the name %s', async (name, defaultPath) => {
        const { rpc, all } = await setup(1);
        electron.showSaveDialog.mockResolvedValue({ canceled: true, filePath: '' });

        await rpc.words.export({ ...all.view, sort, name });
        expect(electron.showSaveDialog).toHaveBeenLastCalledWith(
            expect.objectContaining({ defaultPath })
        );
    });
});

const withTokenizer = () =>
    createRouterClient(router, {
        context: createTestContext({
            tokenizer: {
                run: async input =>
                    runReadSource(input, text =>
                        Array.from(text, (piece, start) =>
                            piece === '星'
                                ? {
                                      kind: 'lexeme',
                                      start,
                                      length: 1,
                                      lexeme: '星',
                                      lexemeReading: 'ホシ',
                                      spelling: '星',
                                      spellingReading: 'ホシ',
                                      reading: 'ホシ',
                                      partOfSpeech: ['名詞', '普通名詞', '一般'],
                                      conjugationType: '',
                                      conjugationForm: ''
                                  }
                                : { kind: 'unrecognized', start, length: 1, joined: false }
                        )
                    ),
                setUserWords: () => undefined
            }
        })
    });

describe('words.add', () => {
    it('adds the chosen parts of a text, each of them once', async () => {
        const rpc = withTokenizer();

        await expect(rpc.words.split({ text: '星と星' })).resolves.toEqual([
            { kind: 'word', text: '星', reading: 'ほし', partOfSpeech: 'noun' },
            { kind: 'unrecognized', text: 'と', reading: '' }
        ]);
        await expect(rpc.words.add({ text: '星と星', parts: [0, 9] })).resolves.toBe(1);
        await expect(rpc.words.count()).resolves.toEqual({ words: 1, known: 0 });
        await expect(rpc.words.split({ text: 'WEBVTT 星' })).resolves.toContainEqual({
            kind: 'word',
            text: '星',
            reading: 'ほし',
            partOfSpeech: 'noun'
        });
        await expect(rpc.words.split({ text: 'magic' })).resolves.toEqual([]);
    });

    it.each([
        ['no text', { text: ' ', parts: [0] }],
        ['a text that is too long', { text: '星'.repeat(201), parts: [0] }],
        ['no part', { text: '星', parts: [] }],
        ['a part before the first', { text: '星', parts: [-1] }]
    ])('refuses %s', async (_, input) => {
        await expect(withTokenizer().words.add(input)).rejects.toMatchObject({
            code: 'BAD_REQUEST'
        });
    });
});
