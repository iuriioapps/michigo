import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { MichigoError } from '@michigo/core';
import type { Piece, TokenizerClient } from '@michigo/tokenizer';
import { describe, expect, it as base } from 'vitest';

import { runSmoke } from './smoke';

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dir', async ({}, { onCleanup }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-smoke-'));
    onCleanup(() => rm(dir, { recursive: true, force: true }));

    return dir;
});

const client = (tokenize: TokenizerClient['tokenize']): TokenizerClient => ({
    tokenize,
    run: async () => undefined,
    setUserWords: () => undefined,
    close: () => undefined
});
const read = async (dir: string): Promise<unknown> =>
    JSON.parse(await readFile(path.join(dir, 'smoke.json'), 'utf8'));

describe('runSmoke', () => {
    it('writes a hash that changes with the pieces', async ({ dir }) => {
        const piece: Piece = { kind: 'unrecognized', start: 0, length: 1, joined: false };
        const one = path.join(dir, 'one');
        const two = path.join(dir, 'two');

        await expect(
            runSmoke(
                client(async () => [[piece]]),
                one
            )
        ).resolves.toBe(0);
        await runSmoke(
            client(async () => [[{ ...piece, length: 2 }]]),
            two
        );

        const results = [await read(one), await read(two)];
        expect(results).toMatchObject([{ pieces: 1 }, { pieces: 1 }]);
        expect(Object(results[0]).hash).toMatch(/^[\da-f]{64}$/);
        expect(Object(results[0]).hash).not.toBe(Object(results[1]).hash);
    });

    it('gives up on a tokenizer that never answers', async ({ dir }) => {
        const never = client(async () => new Promise(() => undefined));

        await expect(runSmoke(never, dir, 10)).resolves.toBe(1);
        await expect(read(dir)).resolves.toMatchObject({ code: 'smoke.timeout' });
    });

    it.each([
        [new MichigoError('tokenizer.wrongBuild'), 'tokenizer.wrongBuild'],
        [new Error('/a/path'), 'smoke.failed']
    ])('fails with a code and no other text: %o', async (error, code) => {
        const dir = await mkdtemp(path.join(tmpdir(), 'michigo-smoke-'));
        const exit = await runSmoke(
            client(async () => {
                throw error;
            }),
            dir
        );
        const result = await read(dir);
        await rm(dir, { recursive: true, force: true });

        expect(exit).toBe(1);
        expect(result).toMatchObject({ code });
        expect(JSON.stringify(result)).not.toContain('/a/path');
    });
});
