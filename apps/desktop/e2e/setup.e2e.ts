import { createHash } from 'node:crypto';
import { mkdtemp, readdir, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zstdCompressSync } from 'node:zlib';

import { TOKENIZER_BUILD } from '@michigo/tokenizer';
import { packTar } from 'modern-tar';
import { _electron as electron } from 'playwright';
import { describe, expect, it as base, onTestFinished } from 'vitest';

const desktopDir = fileURLToPath(new URL('..', import.meta.url));

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dataDir', async ({}, { onCleanup }) => {
    const dir = await realpath(await mkdtemp(path.join(tmpdir(), 'michigo-first-start-')));
    onCleanup(() => rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));

    return dir;
});

const words = Buffer.alloc(100_000, 'words');
const content = zstdCompressSync(
    await packTar([{ header: { name: './dict.words', size: words.length }, body: words }])
);

/** A host of the archive that refuses every connection until it is online. */
async function serve() {
    const host = { online: false, port: 0 };
    const server = createServer((_request, response) => response.end(content));
    server.on('connection', socket => {
        if (!host.online) {
            socket.destroy();
        }
    });
    await new Promise<void>(resolve => {
        server.listen(0, '127.0.0.1', resolve);
    });
    onTestFinished(() => {
        server.closeAllConnections();
        server.close();
    });
    host.port = Number(Object(server.address()).port);

    return host;
}

async function launch(dataDir: string, port: number) {
    const app = await electron.launch({
        args: [desktopDir, `--user-data-dir=${path.join(dataDir, 'user')}`],
        cwd: desktopDir,
        env: {
            ...process.env,
            MICHIGO_DATA_DIR: dataDir,
            // It sends no Manifest, so the copy that came with the app is in use.
            MICHIGO_MANIFEST_URL: `http://127.0.0.1:${String(port)}/`,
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
        const host = await serve();
        const { app, page } = await launch(dataDir, host.port);

        await page.getByRole('heading', { level: 1, name: 'Set up Michigo' }).waitFor();
        await page.getByText('Michigo could not reach the download').waitFor();

        host.online = true;
        await page.getByRole('button', { name: 'Retry', exact: true }).click();
        await page.getByText('Installed', { exact: true }).waitFor();
        await page.getByRole('button', { name: 'Open Michigo' }).click();
        await page.getByRole('heading', { level: 1, name: 'Projects' }).waitFor();
        await expect(readdir(path.join(dataDir, 'tokenizer'))).resolves.toEqual([
            TOKENIZER_BUILD.name
        ]);
        await app.close();

        // The next start needs no host.
        host.online = false;
        const next = await launch(dataDir, host.port);
        await next.page.getByRole('heading', { level: 1, name: 'Projects' }).waitFor();
    });
});
