import { randomUUID } from 'node:crypto';

import { MichigoError } from '@michigo/core';
import { PASTED_TEXT_MAX_LENGTH } from '@michigo/core/schemas';
import type { SourceInput } from '@michigo/source';
import { createRouterClient } from '@orpc/server';
import { describe, expect, it, vi } from 'vitest';

import { readSourceWords } from '../read-source-words';
import { createTestContext } from '../test/context';
import { router } from './index';

vi.mock('electron', () => ({ app: {}, clipboard: {}, ipcMain: { on: () => undefined } }));

function setup() {
    const setUserWords = vi.fn<(words: readonly string[]) => void>();
    const context = createTestContext({
        tokenizer: {
            setUserWords,
            run: async input =>
                // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- what add-source.ts sends.
                readSourceWords(input as SourceInput, text => [
                    { kind: 'unrecognized', start: 0, length: text.length, joined: false }
                ])
        }
    });

    return { rpc: createRouterClient(router, { context }), context, setUserWords };
}

describe('sources.create', () => {
    it('reads a pasted text with the words of the learner and saves it', async () => {
        const { rpc, setUserWords } = setup();
        const project = await rpc.projects.create({ name: 'Starfall' });

        const source = await rpc.sources.create({
            projectId: project.id,
            title: ' 市場 ',
            text: '朝だ。'
        });

        expect(source).toMatchObject({ projectId: project.id, title: '市場', format: 'text' });
        expect(source.fileName).toBeUndefined();
        expect(setUserWords).toHaveBeenCalledWith([]);
    });

    it('hands on the code when the text holds no Japanese', async () => {
        const { rpc } = setup();
        const project = await rpc.projects.create({ name: 'Starfall' });

        await expect(
            rpc.sources.create({ projectId: project.id, title: 'x', text: 'English' })
        ).rejects.toThrow('source.noJapanese');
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
            { projectId: randomUUID(), title: 'x', text: 'あ'.repeat(PASTED_TEXT_MAX_LENGTH + 1) }
        ]
    ])('refuses %s', async (_, input) => {
        await expect(setup().rpc.sources.create(input)).rejects.toThrow('Input validation failed');
    });
});
