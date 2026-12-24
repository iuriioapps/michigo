import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TOKENIZER_BUILD } from '@michigo/tokenizer';
import { describe, expect, it as base, onTestFinished } from 'vitest';

const desktopDir = fileURLToPath(new URL('..', import.meta.url));
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the package's main export is the path of its binary.
const electronPath = createRequire(import.meta.url)('electron') as string;
// As Playwright does: the sandbox helper of an unpacked Electron is not set up on Linux.
const sandbox = process.platform === 'linux' ? ['--no-sandbox'] : [];
const dictionary = process.env['MICHIGO_TOKENIZER_DICT'] ?? '';
if (process.env['CI'] !== undefined && dictionary === '') {
    throw new Error('CI must run this with the real dictionary: set MICHIGO_TOKENIZER_DICT.');
}

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dir', async ({}, { onCleanup }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-smoke-'));
    onCleanup(() => rm(dir, { recursive: true, force: true }));

    return dir;
});

async function smoke(dir: string): Promise<{ exit: unknown; result: unknown; stderr: string }> {
    const app = spawn(
        electronPath,
        [...sandbox, desktopDir, `--user-data-dir=${path.join(dir, 'user')}`, '--smoke-tokenize'],
        { env: { ...process.env, MICHIGO_DATA_DIR: dir }, stdio: ['ignore', 'ignore', 'pipe'] }
    );
    onTestFinished(() => {
        app.kill();
    });
    let stderr = '';
    app.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
    });
    const [exit] = await once(app, 'exit');
    // No file means that the app did not start, and stderr then says why.
    const text = await readFile(path.join(dir, 'smoke.json'), 'utf8').catch(() => 'null');

    return { exit, result: JSON.parse(text), stderr };
}

describe('--smoke-tokenize', () => {
    it('reports from the tokenizer process that no dictionary is installed', async ({ dir }) => {
        await expect(smoke(dir)).resolves.toMatchObject({
            exit: 1,
            result: { build: TOKENIZER_BUILD.name, code: 'tokenizer.notInstalled' }
        });
    });

    it.skipIf(dictionary === '')('writes the hash of the real tokens', async ({ dir }) => {
        await mkdir(path.join(dir, 'tokenizer'));
        await symlink(dictionary, path.join(dir, 'tokenizer', TOKENIZER_BUILD.name), 'junction');

        await expect(smoke(dir)).resolves.toMatchObject({
            exit: 0,
            result: { hash: expect.stringMatching(/^[\da-f]{64}$/) }
        });
    });
});
