import { EventEmitter } from 'node:events';
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { Logger } from '@michigo/core';
import { describe, expect, it as base, vi } from 'vitest';

import { TOKENIZER_BUILD, type TokenizerBuild } from './build';
import { type TokenizerProcess, createTokenizerClient } from './client';
import type { ToTokenizer } from './messages';
import { serveTokenizer } from './serve';
import { buildTinyDictionary, realDictionary } from './test/dictionary';

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('tiny', async ({}, { onCleanup }) => {
    const { dir, build, remove } = await buildTinyDictionary();
    onCleanup(remove);

    return { dir, build };
});

// The process side in this one, with the copy that a real message makes.
function setup(dictionaryDir: string, build: TokenizerBuild) {
    const lines: { event: string; fields: Record<string, unknown> }[] = [];
    const children: EventEmitter[] = [];
    const kill = vi.fn<() => void>();
    const onExit = vi.fn<(code: number) => void>();
    const write: Logger['info'] = (_scope, event, fields = {}) => {
        lines.push({ event, fields });
    };
    const client = createTokenizerClient({
        start() {
            const child = new EventEmitter();
            const answer = serveTokenizer({
                dictionaryDir,
                build,
                log: { info: write, warn: write, error: write },
                post: message => {
                    setImmediate(() => child.emit('message', structuredClone(message)));
                }
            });

            children.push(child);

            return Object.assign(child, {
                kill,
                postMessage: (message: ToTokenizer) => {
                    setImmediate(() => {
                        answer(structuredClone(message));
                    });
                }
            }) satisfies TokenizerProcess;
        },
        onLog: () => undefined,
        onExit
    });

    return { client, lines, children, kill, onExit };
}

describe('the tokenizer process', () => {
    it('returns the tokens of each text, and logs the call without its text', async ({ tiny }) => {
        const { client, lines, children } = setup(tiny.dir, tiny.build);

        expect(children).toHaveLength(0);
        const [first, second] = await client.tokenize(['古い本を', '灯'], 'action-1');

        expect(first?.map(token => token.surface)).toEqual(['古い', '本', 'を']);
        expect(second).toMatchObject([{ surface: '灯', isUnknown: true }]);
        await client.tokenize(['本']);
        expect(children).toHaveLength(1);
        expect(lines.map(line => line.event)).toEqual([
            'tokenizer.ready',
            'tokenizer.call.done',
            'tokenizer.call.done'
        ]);
        expect(lines[1]?.fields).toMatchObject({ actionId: 'action-1', texts: 2 });
        expect(JSON.stringify(lines)).not.toContain('古い');
    });

    it('fails until the dictionary is installed, and then opens it', async ({ tiny }) => {
        const later = path.join(tiny.dir, '..', 'later');
        const { client } = setup(later, tiny.build);

        await expect(client.tokenize(['本'])).rejects.toThrow('tokenizer.notInstalled');
        await cp(tiny.dir, later, { recursive: true });
        await expect(client.tokenize(['本'])).resolves.toHaveLength(1);
    });

    it('refuses a dictionary from another version of Lindera', async ({ tiny }) => {
        const { client } = setup(tiny.dir, { ...tiny.build, lindera: '7.3.0' });

        await expect(client.tokenize(['本'])).rejects.toThrow('tokenizer.wrongBuild');
    });

    it('refuses a dictionary that gives other tokens', async ({ tiny }) => {
        const { client } = setup(tiny.dir, { ...TOKENIZER_BUILD });

        await expect(client.tokenize(['本'])).rejects.toThrow('tokenizer.wrongBuild');
    });

    it.for([
        ['metadata.json', '{'],
        ['dict.words', undefined]
    ] as const)('refuses a dictionary with a broken %s', async ([name, text], { tiny }) => {
        const broken = path.join(tiny.dir, '..', 'broken');
        await cp(tiny.dir, broken, {
            recursive: true,
            filter: source => path.basename(source) !== name
        });
        if (text !== undefined) {
            await writeFile(path.join(broken, name), text);
        }
        const { client } = setup(broken, tiny.build);

        await expect(client.tokenize(['本'])).rejects.toThrow('tokenizer.unreadable');
    });

    it('answers a call that throws with a code, and goes on', async ({ tiny }) => {
        const { client } = setup(tiny.dir, tiny.build);
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- stands in for a fault of the binding.
        const broken = [undefined] as unknown as string[];

        await expect(client.tokenize(broken)).rejects.toThrow('tokenizer.failed');
        await expect(client.tokenize(['本'])).resolves.toHaveLength(1);
    });

    it('fails the open calls when the process ends, and starts a new one', async ({ tiny }) => {
        const { client, children, onExit } = setup(tiny.dir, tiny.build);
        const call = client.tokenize(['本']);
        children[0]?.emit('exit', 11);

        await expect(call).rejects.toThrow('tokenizer.stopped');
        expect(onExit).toHaveBeenCalledWith(11);
        await expect(client.tokenize(['本'])).resolves.toHaveLength(1);
        expect(children).toHaveLength(2);
    });

    it('ends its process on close, and takes no more calls', async ({ tiny }) => {
        const { client, children, kill, onExit } = setup(tiny.dir, tiny.build);
        await client.tokenize(['本']);
        client.close();
        children[0]?.emit('exit', 0);

        expect(kill).toHaveBeenCalledOnce();
        expect(onExit).not.toHaveBeenCalled();
        await expect(client.tokenize(['本'])).rejects.toThrow('tokenizer.stopped');
    });
});

describe('the pinned build', () => {
    it('names the version of Lindera that Michigo installs', async () => {
        const file = path.join(import.meta.dirname, '../node_modules/lindera/package.json');
        const installed: unknown = JSON.parse(await readFile(file, 'utf8'));

        expect(TOKENIZER_BUILD.lindera).toBe(Object(installed).version);
        expect(TOKENIZER_BUILD.name).toContain(TOKENIZER_BUILD.lindera);
    });

    it.skipIf(realDictionary === '')('is the real dictionary', async () => {
        const { client } = setup(realDictionary, TOKENIZER_BUILD);
        const [tokens] = await client.tokenize(['すげぇ']);

        expect(tokens?.[0]?.details.slice(6, 8)).toEqual(['スゴイ', '凄い']);
    });
});
