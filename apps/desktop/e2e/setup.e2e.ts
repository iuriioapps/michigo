import { createHash } from 'node:crypto';
import { mkdtemp, readdir, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zstdCompressSync } from 'node:zlib';

import { TOKENIZER_BUILD } from '@michigo/tokenizer';
import { tar } from '@michigo/tokenizer/test/tar';
import { _electron as electron } from 'playwright';
import { describe, expect, it as base, onTestFinished } from 'vitest';

const desktopDir = fileURLToPath(new URL('..', import.meta.url));

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dataDir', async ({}, { onCleanup }) => {
    const dir = await realpath(await mkdtemp(path.join(tmpdir(), 'michigo-first-start-')));
    onCleanup(() => rm(dir, { recursive: true, force: true }));

    return dir;
});

const words = Buffer.alloc(100_000, 'words');
const content = zstdCompressSync(tar([{ name: './dict.words', data: words }]));

/** Serves the archive on `port`, or on a free one, and returns the port. */
async function serve(port = 0) {
    const server = createServer((_request, response) => response.end(content));
    await new Promise<void>(resolve => {
        server.listen(port, '127.0.0.1', resolve);
    });
    const close = async () =>
        new Promise<void>(resolve => {
            server.closeAllConnections();
            server.close(() => {
                resolve();
            });
        });

    return { port: Number(Object(server.address()).port), close };
}

async function launch(dataDir: string, port: number) {
    const app = await electron.launch({
        args: [desktopDir, `--user-data-dir=${path.join(dataDir, 'user')}`],
        cwd: desktopDir,
        env: {
            ...process.env,
            MICHIGO_DATA_DIR: dataDir,
            MICHIGO_TOKENIZER_ARCHIVE: JSON.stringify({
                url: `http://127.0.0.1:${String(port)}/dictionary`,
                size: content.length,
                unpackedSize: words.length,
                sha256: createHash('sha256').update(content).digest('hex')
            })
        }
    });
    onTestFinished(() => app.close());

    return { app, page: await app.firstWindow() };
}

describe('the first start', () => {
    it('waits for a connection, installs the dictionary and opens the app', async ({ dataDir }) => {
        const { port, close } = await serve();
        await close();
        const { app, page } = await launch(dataDir, port);

        await page.getByRole('heading', { level: 1, name: 'Set up Michigo' }).waitFor();
        await page.getByText('No network connection').waitFor();

        const server = await serve(port);
        onTestFinished(server.close);
        await page.getByRole('button', { name: 'Retry', exact: true }).click();
        await page.getByText('Installed', { exact: true }).waitFor();
        await page.getByRole('button', { name: 'Open Michigo' }).click();
        await page.getByRole('heading', { level: 1, name: 'Projects' }).waitFor();
        await expect(readdir(path.join(dataDir, 'tokenizer'))).resolves.toEqual([
            TOKENIZER_BUILD.name
        ]);
        await app.close();

        // The next start needs no host.
        await server.close();
        const next = await launch(dataDir, port);
        await next.page.getByRole('heading', { level: 1, name: 'Projects' }).waitFor();
    });
});
