import { type Logger, MichigoError } from '@michigo/core';
import type { ManifestEntry } from '@michigo/core/schemas';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, rename, rm, stat, statfs } from 'node:fs/promises';
import path from 'node:path';

import type { Fetch } from './load';

/**
 * Why a host did not give the file, from the least telling to the most:
 * - `download.noConnection`: no host answered
 * - `download.failed`: a host answered with something else, or the transfer broke off
 * - `download.wrongHash`: the bytes are not the file that was asked for
 *
 * Two more codes come from this computer: `download.noSpace` when the disk is too full, and
 * `download.notSaved` for any other failure to write.
 */
const HOST_CODES = ['download.noConnection', 'download.failed', 'download.wrongHash'] as const;
type HostCode = (typeof HOST_CODES)[number];

export interface DownloadOptions {
    /** For the Tokenizer dictionary, the caller sets the size and hash from the app and not from the Manifest. */
    readonly file: Pick<ManifestEntry, 'id' | 'urls' | 'size' | 'sha256'>;
    /** The folder for unfinished files, on the same disk as `target`. */
    readonly dir: string;
    readonly target: string;
    /** Bytes that the caller needs after the download, such as the unpacked size. */
    readonly extraBytes?: number;
    readonly fetch: Fetch;
    readonly log: Logger;
    /** An abort rejects with the signal's reason, and a pinned file resumes on the next call. */
    readonly signal?: AbortSignal;
    readonly onProgress?: (bytes: number) => void;
    readonly freeBytes?: (dir: string) => Promise<number>;
    /** A host that sends nothing for this long counts as gone. */
    readonly stallMs?: number;
}

/** An entry without a size could fill the disk. The largest known one has 8 MB. */
const UNPINNED_MAX_BYTES = 256 * 1024 * 1024;

/**
 * Downloads one file to `target`, which only ever holds a complete, checked file.
 *
 * A pinned file resumes across restarts. Its partial file carries the hash as its name, so the
 * bytes fit any host, and the hash check at the end catches those that do not.
 * shortcut: two calls for one file would write the same partial file, until something other than
 * one pending action starts downloads.
 */
export async function download(options: DownloadOptions): Promise<void> {
    const { file, dir, target, extraBytes = 0, log, signal, freeBytes = freeBytesOf } = options;
    // The prefix keeps an id such as `nul` from being a device on Windows.
    const partial = path.join(dir, `${file.sha256 ?? `entry-${file.id}`}.partial`);
    const start = performance.now();
    let failure: HostError | undefined;

    try {
        await mkdir(dir, { recursive: true });
        await mkdir(path.dirname(target), { recursive: true });
        const done = file.sha256 === undefined ? 0 : await sizeOf(partial);
        // Before any host answers, so a failure shows what is kept.
        if (done > 0) {
            options.onProgress?.(done);
        }

        if ((await freeBytes(dir)) < Math.max(0, (file.size ?? 0) - done) + extraBytes) {
            throw new MichigoError('download.noSpace');
        }
        for (const [host, url] of file.urls.entries()) {
            try {
                await transfer(url, partial, options);
            } catch (error) {
                signal?.throwIfAborted();
                if (!(error instanceof HostError)) {
                    throw error;
                }
                // The place in the list, never the address, which can hold a key.
                const { code, status } = error;
                log.warn('manifest', 'download.host.failed', { id: file.id, host, code, status });
                if (
                    failure === undefined ||
                    HOST_CODES.indexOf(code) > HOST_CODES.indexOf(failure.code)
                ) {
                    failure = error;
                }
                continue;
            }
            await syncToDisk(partial);
            signal?.throwIfAborted();
            await rename(partial, target);
            log.info('manifest', 'download.end', {
                id: file.id,
                durationMs: Math.round(performance.now() - start)
            });

            return;
        }
        throw new MichigoError(failure?.code ?? 'download.failed', { cause: failure?.cause });
    } catch (error) {
        if (file.sha256 === undefined) {
            await rm(partial, { force: true });
        }
        signal?.throwIfAborted();
        if (!(error instanceof MichigoError) && error instanceof Error && 'code' in error) {
            throw new MichigoError(
                error.code === 'ENOSPC' ? 'download.noSpace' : 'download.notSaved',
                { cause: error }
            );
        }
        throw error;
    }
}

/** A failure of one host, after which the next one gets its turn. */
class HostError extends Error {
    readonly code: HostCode;
    readonly status: number | undefined;

    constructor(code: HostCode, status?: number, cause?: unknown) {
        super(code, { cause });
        this.code = code;
        this.status = status;
    }
}

/** Leaves the whole, checked file in `partial`. */
async function transfer(url: string, partial: string, options: DownloadOptions): Promise<void> {
    const { file, stallMs = 30_000 } = options;
    const stop = new AbortController();
    const timer = setTimeout(() => {
        stop.abort();
    }, stallMs);
    const signal =
        options.signal === undefined ? stop.signal : AbortSignal.any([stop.signal, options.signal]);
    const hash = createHash('sha256');
    const add = (chunk: Uint8Array) => {
        hash.update(chunk);
        timer.refresh();
    };
    let offset = file.sha256 === undefined ? 0 : await sizeOf(partial);

    try {
        // A file that is already whole goes straight to the hash check.
        const response =
            offset === file.size
                ? undefined
                : await request(url, offset, file, options.fetch, signal);
        timer.refresh();

        if (response?.status === 200) {
            offset = 0;
        }
        if (offset > 0) {
            // The hash starts with the bytes that an earlier call left on disk.
            for await (const chunk of createReadStream(partial, { end: offset - 1, signal })) {
                add(chunk);
            }
        }
        if (response !== undefined) {
            await receive(response, partial, offset, add, options);
        }
    } finally {
        clearTimeout(timer);
        // Ends the transfer after a failure on this side. After a full read it does nothing.
        stop.abort();
    }
    if (file.sha256 !== undefined && hash.digest('hex') !== file.sha256) {
        await rm(partial, { force: true });
        if (offset === 0) {
            throw new HostError('download.wrongHash');
        }
        // A crash can leave a bad end in the partial file, so the host gets one clean try.
        await transfer(url, partial, options);
    }
}

/** Asks for the file from `offset` on. The answer is a 206 for exactly that part, or a 200 for all of it. */
async function request(
    url: string,
    offset: number,
    file: DownloadOptions['file'],
    fetch: Fetch,
    signal: AbortSignal
): Promise<Response> {
    const response = await fetch(url, {
        headers: {
            // A host must not pack the file once more: the hash and the size are of the file itself.
            'accept-encoding': 'identity',
            ...(offset > 0 && { range: `bytes=${String(offset)}-` })
        },
        // Electron's `net.fetch` would keep a second copy on disk, and give a retry the same bad bytes.
        cache: 'no-store',
        signal
    }).catch((error: unknown) => {
        throw new HostError('download.noConnection', undefined, error);
    });
    const { status, headers } = response;
    const size = String(file.size);
    const range = `bytes ${String(offset)}-${String((file.size ?? 0) - 1)}/${size}`;
    // An error page that a host sends as a 200, say. It must not take the place of a good partial file.
    const isOtherFile =
        file.size !== undefined &&
        !headers.has('content-encoding') &&
        (headers.get('content-length') ?? size) !== size;

    if (
        (status === 200 && !isOtherFile) ||
        (status === 206 && offset > 0 && headers.get('content-range') === range)
    ) {
        return response;
    }
    // The connection may be gone already, and the answer is of no use either way.
    await response.body?.cancel().catch(() => undefined);
    if (offset > 0 && (status === 206 || status === 416)) {
        return request(url, 0, file, fetch, signal);
    }
    throw new HostError('download.failed', status);
}

/** Writes the body to `partial` from `offset` on. */
async function receive(
    { status, body }: Response,
    partial: string,
    offset: number,
    add: (chunk: Uint8Array) => void,
    { file: { size }, onProgress }: DownloadOptions
): Promise<void> {
    const reader = body?.getReader();
    const file = await open(partial, offset > 0 ? 'a' : 'w');
    let received = offset;

    try {
        for (;;) {
            const next = await reader?.read().catch((error: unknown) => {
                throw new HostError('download.failed', status, error);
            });
            if (next?.value === undefined) {
                break;
            }
            received += next.value.byteLength;
            if (received > (size ?? UNPINNED_MAX_BYTES)) {
                break;
            }
            add(next.value);
            await file.appendFile(next.value);
            onProgress?.(received);
        }
    } finally {
        await file.close();
    }
    if (size !== undefined && received > size) {
        await rm(partial, { force: true });
        throw new HostError('download.wrongHash', status);
    }
    if (received < (size ?? 1) || received > (size ?? UNPINNED_MAX_BYTES)) {
        throw new HostError('download.failed', status);
    }
}

/** The rename must not reach the disk before the bytes do. */
async function syncToDisk(file: string): Promise<void> {
    // Windows syncs only a file that is open for writing.
    const handle = await open(file, 'r+');

    try {
        await handle.sync();
    } finally {
        await handle.close();
    }
}

async function sizeOf(file: string): Promise<number> {
    return stat(file).then(
        stats => stats.size,
        (error: unknown) => {
            if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
                return 0;
            }
            throw error;
        }
    );
}

async function freeBytesOf(dir: string): Promise<number> {
    const { bavail, bsize } = await statfs(dir);

    return bavail * bsize;
}
