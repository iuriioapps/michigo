import { MichigoError } from '@michigo/core';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it as base, vi } from 'vitest';

import { type DownloadOptions, download } from './download';
import { captureLog, closedAddress, serve } from './test/server';

const it = base.extend(
    'dataDir',
    // oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
    async ({}, { onCleanup }) => {
        const dir = await mkdtemp(path.join(tmpdir(), 'michigo-download-'));
        onCleanup(() => rm(dir, { recursive: true, force: true }));

        return dir;
    }
);

const content = Buffer.from(Array.from({ length: 300_000 }, (_, index) => (index * 7) % 251));
const sha256 = createHash('sha256').update(content).digest('hex');
const pinned = { size: content.length, sha256 };

/** Serves `body` as GitHub does: ranges work, and one past the end gives 416. */
function sendFile(request: IncomingMessage, response: ServerResponse, body = content) {
    const start = Number(/^bytes=(\d+)-$/.exec(request.headers.range ?? '')?.[1] ?? 0);

    if (start === 0) {
        response.writeHead(200, { 'content-length': body.length }).end(body);
    } else if (start >= body.length) {
        response.writeHead(416, { 'content-range': `bytes */${String(body.length)}` }).end();
    } else {
        const range = `bytes ${String(start)}-${String(body.length - 1)}/${String(body.length)}`;
        response.writeHead(206, { 'content-range': range }).end(body.subarray(start));
    }
}

function setup(dataDir: string, urls: string[], file: Partial<DownloadOptions['file']> = pinned) {
    const log = captureLog();
    const target = path.join(dataDir, 'reference', 'unidic.bin');
    const dir = path.join(dataDir, 'downloads');
    const partial = path.join(dir, `${file.sha256 ?? 'entry-unidic'}.partial`);
    const options = { file: { id: 'unidic', urls, ...file }, dir, target, fetch, log };

    return {
        log,
        partial,
        run: (extra: Partial<DownloadOptions> = {}) => download({ ...options, ...extra }),
        saved: () => readFile(target),
        keep: async (bytes: Buffer) => {
            await mkdir(dir, { recursive: true });
            await writeFile(partial, bytes);
        },
        /** Every file under the data folder. */
        files: async () =>
            (await readdir(dataDir, { recursive: true, withFileTypes: true }))
                .filter(item => item.isFile())
                .map(item => item.name)
    };
}

describe('download', () => {
    it('saves a file, reports the progress and leaves nothing else', async ({ dataDir }) => {
        const url = await serve(sendFile);
        const { run, saved, files, log } = setup(dataDir, [url]);
        const onProgress = vi.fn<(bytes: number) => void>();

        await run({ onProgress });

        expect(content.equals(await saved())).toBe(true);
        expect(await files()).toEqual(['unidic.bin']);
        expect(onProgress).toHaveBeenLastCalledWith(content.length);
        expect(log.lines).toMatchObject([{ event: 'download.end', fields: { id: 'unidic' } }]);
    });

    it('asks for the plain file, and lets nothing cache it', async ({ dataDir }) => {
        const spy = vi.fn<typeof fetch>(fetch);
        const { run } = setup(dataDir, [await serve(sendFile)]);

        await run({ fetch: spy });

        expect(spy.mock.calls[0]?.[1]).toMatchObject({
            cache: 'no-store',
            headers: { 'accept-encoding': 'identity' }
        });
    });

    it('resumes after the connection broke', async ({ dataDir }) => {
        const ranges: (string | undefined)[] = [];
        let connection: ServerResponse | undefined;
        const url = await serve((request, response) => {
            ranges.push(request.headers.range);
            if (ranges.length === 1) {
                response.writeHead(200, { 'content-length': content.length });
                response.write(content.subarray(0, 100_000));
                connection = response;
            } else {
                sendFile(request, response);
            }
        });
        const { run, saved, files, partial } = setup(dataDir, [url]);

        await expect(run({ onProgress: () => connection?.destroy() })).rejects.toThrow(
            new MichigoError('download.failed')
        );
        expect(await files()).toEqual([path.basename(partial)]);
        const kept = (await readFile(partial)).length;
        await run();

        expect(kept).toBeGreaterThan(0);
        expect(ranges).toEqual([undefined, `bytes=${String(kept)}-`]);
        expect(content.equals(await saved())).toBe(true);
    });

    it('stops on an abort, keeps the part and goes on later', async ({ dataDir }) => {
        const url = await serve((request, response) => {
            if (request.headers.range === undefined) {
                response.writeHead(200).write(content.subarray(0, 100_000));
            } else {
                sendFile(request, response);
            }
        });
        const { run, saved, files } = setup(dataDir, [url, url]);
        const controller = new AbortController();
        const reason = new Error('canceled by the learner');

        await expect(
            run({
                signal: controller.signal,
                onProgress: () => {
                    controller.abort(reason);
                }
            })
        ).rejects.toBe(reason);
        expect(await files()).toHaveLength(1);
        await run();

        expect(content.equals(await saved())).toBe(true);
    });

    it.for([
        ['ignores ranges', 200, {}],
        ['answers with another part', 206, { 'content-range': 'bytes 0-9/10' }]
    ] as const)('starts over when the host %s', async ([, status, headers], { dataDir }) => {
        const url = await serve((request, response) => {
            if (request.headers.range === undefined) {
                sendFile(request, response);
            } else {
                response.writeHead(status, headers).end(content);
            }
        });
        const { run, saved, keep } = setup(dataDir, [url]);
        await keep(content.subarray(0, 1000));

        await run();

        expect(content.equals(await saved())).toBe(true);
    });

    it('needs no host for a file that is already whole', async ({ dataDir }) => {
        const { run, saved, keep } = setup(dataDir, [await closedAddress()]);
        await keep(content);

        await run();

        expect(content.equals(await saved())).toBe(true);
    });

    it.for([
        ['a bad part', content.subarray(0, 1000).map(byte => byte ^ 1)],
        ['a whole file with bad bytes', Buffer.alloc(content.length)],
        ['more bytes than the file has', Buffer.alloc(content.length + 1)]
    ] as const)('replaces %s from a crash', async ([, bytes], { dataDir }) => {
        const { run, saved, keep } = setup(dataDir, [await serve(sendFile)]);
        await keep(Buffer.from(bytes));

        await run();

        expect(content.equals(await saved())).toBe(true);
    });

    it.for([
        ['other bytes', Buffer.alloc(content.length)],
        ['too many bytes', Buffer.concat([content, content])]
    ] as const)('leaves nothing in place for %s', async ([, body], { dataDir }) => {
        const url = await serve((_request, response) => {
            // No content-length, so only the bytes tell.
            response.writeHead(200);
            response.write(body.subarray(0, 1000));
            response.end(body.subarray(1000));
        });
        const { run, files } = setup(dataDir, [url]);

        await expect(run()).rejects.toThrow(new MichigoError('download.wrongHash'));

        expect(await files()).toEqual([]);
    });

    it('takes the next host after a failure, and logs no address', async ({ dataDir }) => {
        const bad = await serve((_request, response) => {
            response.writeHead(503).end();
        });
        const { run, saved, log } = setup(dataDir, [
            `${await closedAddress()}/a?key=s3cret`,
            `${bad}/b?key=s3cret`,
            await serve(sendFile)
        ]);

        await run();

        expect(content.equals(await saved())).toBe(true);
        expect(log.lines.map(({ fields }) => fields)).toMatchObject([
            { host: 0, code: 'download.noConnection' },
            { host: 1, code: 'download.failed', status: 503 },
            { id: 'unidic' }
        ]);
        expect(JSON.stringify(log.lines)).not.toMatch(/s3cret|127\.0\.0\.1|michigo-download/);
    });

    it('gives up on a host that goes silent', async ({ dataDir }) => {
        const url = await serve((_request, response) => {
            response.writeHead(200).write(content.subarray(0, 1000));
        });

        await expect(setup(dataDir, [url]).run({ stallMs: 1000 })).rejects.toThrow(
            new MichigoError('download.failed')
        );
    });

    it('asks no host when the disk is too full, and counts the part it has', async ({
        dataDir
    }) => {
        const listener =
            vi.fn<(request: IncomingMessage, response: ServerResponse) => void>(sendFile);
        const { run, keep } = setup(dataDir, [await serve(listener)]);
        await keep(content.subarray(0, 1000));
        const needed = content.length - 1000 + 500;
        const withFree = (free: number) =>
            run({ extraBytes: 500, freeBytes: () => Promise.resolve(free) });

        await expect(withFree(needed - 1)).rejects.toThrow(new MichigoError('download.noSpace'));
        expect(listener).not.toHaveBeenCalled();
        await withFree(needed);

        expect(listener).toHaveBeenCalledTimes(1);
    });

    it('reports a disk that fills up on the way', async ({ dataDir }) => {
        const full = Object.assign(new Error('no space left'), { code: 'ENOSPC' });
        const closed = Promise.withResolvers<void>();
        const url = await serve((_request, response) => {
            response.on('close', closed.resolve);
            // The host has more to send, so only the downloader can end this.
            response.writeHead(200).write(content.subarray(0, 1000));
        });

        await expect(
            setup(dataDir, [url]).run({
                onProgress: () => {
                    throw full;
                }
            })
        ).rejects.toThrow(new MichigoError('download.noSpace'));
        await closed.promise;
    });

    it('asks again without a range when the host has less than the part on disk', async ({
        dataDir
    }) => {
        const ranges: (string | undefined)[] = [];
        const url = await serve((request, response) => {
            ranges.push(request.headers.range);
            sendFile(request, response);
        });
        const { run, saved, keep } = setup(dataDir, [url]);
        await keep(Buffer.alloc(content.length + 1));

        await run();

        expect(ranges).toEqual([`bytes=${String(content.length + 1)}-`, undefined]);
        expect(content.equals(await saved())).toBe(true);
    });

    it('keeps the part when a host answers with a page of its own', async ({ dataDir }) => {
        const url = await serve((_request, response) => {
            response.writeHead(200, { 'content-length': 6 }).end('Log in');
        });
        const { run, keep, partial } = setup(dataDir, [url]);
        await keep(content.subarray(0, 1000));

        await expect(run()).rejects.toThrow(new MichigoError('download.failed'));

        expect(await readFile(partial)).toHaveLength(1000);
    });

    it('goes on as long as bytes arrive', async ({ dataDir }) => {
        const url = await serve((_request, response) => {
            response.writeHead(200, { 'content-length': content.length });
            for (let part = 0; part < 5; part += 1) {
                setTimeout(() => {
                    response.write(content.subarray(part * 60_000, (part + 1) * 60_000));
                }, part * 300);
            }
        });
        const { run, saved } = setup(dataDir, [url]);

        await run({ stallMs: 1000 });

        expect(content.equals(await saved())).toBe(true);
    });

    it('stops before it puts a file in place that was already whole', async ({ dataDir }) => {
        const { run, files, keep, partial } = setup(dataDir, [await closedAddress()]);
        await keep(content);
        const reason = new Error('canceled by the learner');

        await expect(run({ signal: AbortSignal.abort(reason) })).rejects.toBe(reason);

        expect(await files()).toEqual([path.basename(partial)]);
    });

    it('ends with the most telling failure, and keeps the file that is in place', async ({
        dataDir
    }) => {
        const wrong = await serve((request, response) => {
            sendFile(request, response, Buffer.alloc(content.length));
        });
        const broken = await serve((_request, response) => {
            response.writeHead(503).end();
        });
        const closed = await closedAddress();
        await setup(dataDir, [await serve(sendFile)]).run();

        const code = async (...urls: string[]) => {
            const { run, saved } = setup(dataDir, urls);
            const error: unknown = await run().catch((caught: unknown) => caught);
            expect(content.equals(await saved())).toBe(true);

            return error;
        };

        expect(await code(wrong, broken, closed)).toEqual(new MichigoError('download.wrongHash'));
        expect(await code(broken, closed)).toEqual(new MichigoError('download.failed'));
        expect(await code(closed)).toMatchObject({ message: 'download.noConnection' });
    });

    it('reports a file that could not be put in place, and keeps the part', async ({ dataDir }) => {
        const { run, files, partial } = setup(dataDir, [await serve(sendFile)]);
        await mkdir(path.join(dataDir, 'reference', 'unidic.bin', 'blocked'), { recursive: true });

        await expect(run()).rejects.toThrow(new MichigoError('download.notSaved'));

        expect(await files()).toEqual([path.basename(partial)]);
    });

    it('refuses an unpinned file with no bytes', async ({ dataDir }) => {
        const url = await serve((_request, response) => {
            response.writeHead(200).end();
        });

        await expect(setup(dataDir, [url], {}).run()).rejects.toThrow(
            new MichigoError('download.failed')
        );
    });

    it('takes an unpinned file as it is, and never resumes it', async ({ dataDir }) => {
        const listener =
            vi.fn<(request: IncomingMessage, response: ServerResponse) => void>(sendFile);
        const { run, saved, keep } = setup(dataDir, [await serve(listener)], {});
        await keep(content.subarray(0, 1000));

        await run();

        expect(listener.mock.calls[0]?.[0].headers.range).toBeUndefined();
        expect(content.equals(await saved())).toBe(true);
    });

    it('keeps no part of an unpinned file that failed', async ({ dataDir }) => {
        const url = await serve((_request, response) => {
            response.writeHead(200, { 'content-length': content.length });
            response.write(content.subarray(0, 1000), () => response.destroy());
        });
        const { run, files } = setup(dataDir, [url], {});

        await expect(run()).rejects.toThrow(new MichigoError('download.failed'));

        expect(await files()).toEqual([]);
    });
});
