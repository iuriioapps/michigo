import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { type FileHandle, mkdir, open, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as setTimeoutAsync } from 'node:timers/promises';
import { createZstdDecompress } from 'node:zlib';

import { MichigoError } from '@michigo/core';

export interface InstallOptions {
    /** The `tar.zst` of the build. The caller has checked its hash. */
    readonly archive: string;
    /** Holds one folder for each build, and nothing else. */
    readonly root: string;
    /** The name of the build, and so of its folder. */
    readonly name: string;
    /** An abort rejects with the signal's reason, and leaves the installed builds as they are. */
    readonly signal?: AbortSignal;
    /** The bytes of the files so far. */
    readonly onProgress?: (bytes: number) => void;
}

const LEFTOVER = 'tmp-';

/**
 * Deletes what a killed install left in `root`, which can be 1 GB. Call it before a download checks
 * the free space. With the `installed` build, it deletes everything else.
 */
export async function removeLeftovers(root: string, installed?: string): Promise<void> {
    const entries = await readdir(root).catch(() => []);

    await removeAll(
        root,
        entries.filter(entry =>
            installed === undefined ? entry.startsWith(LEFTOVER) : entry !== installed
        )
    );
}

/** Never fails: what stays now is deleted the next time. */
async function removeAll(root: string, entries: readonly string[]): Promise<void> {
    await Promise.allSettled(
        entries.map(async entry => rm(path.join(root, entry), { recursive: true, force: true }))
    );
}

/**
 * Unpacks a Tokenizer dictionary into `root/name`, which only ever holds a complete one, and then
 * deletes everything else in `root`. A crash can leave no folder, and never half of one. One install
 * runs at a time, and no process may have an older build open: Windows deletes no file that is
 * in use.
 */
export async function installDictionary(options: InstallOptions): Promise<void> {
    const { archive, root, name, signal, onProgress } = options;
    const target = path.join(root, name);
    const temporary = path.join(root, `${LEFTOVER}${randomUUID()}`);

    await removeLeftovers(root);
    try {
        await mkdir(temporary, { recursive: true });
        await unpack(archive, temporary, signal, onProgress);
        signal?.throwIfAborted();
        await replace(target, temporary, path.join(root, `${LEFTOVER}${randomUUID()}`), signal);
    } catch (error) {
        await rm(temporary, { recursive: true, force: true }).catch(() => undefined);
        signal?.throwIfAborted();
        if (error instanceof MichigoError) {
            throw error;
        }
        // Only a failed call to the system has a `syscall`. The others come from the decompressor.
        // The archive is the one file that is read, so a bad sector needs a new copy of it.
        if (
            !(error instanceof Error && 'syscall' in error && 'code' in error) ||
            error.syscall === 'read'
        ) {
            throw new MichigoError('tokenizer.badArchive', { cause: error });
        }
        // The codes of a download, which this is the last step of.
        throw new MichigoError(error.code === 'ENOSPC' ? 'download.noSpace' : 'download.notSaved', {
            cause: error
        });
    }
    await removeLeftovers(root, name);
}

/** Puts `next` at `target`. The folder that is there, a broken one say, waits at `aside` and comes back after a failure. */
async function replace(
    target: string,
    next: string,
    aside: string,
    signal?: AbortSignal
): Promise<void> {
    const moved = await renameWhenFree(target, aside, signal).then(
        () => true,
        (error: unknown) => {
            if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
                return false;
            }
            throw error;
        }
    );

    try {
        await renameWhenFree(next, target, signal);
    } catch (error) {
        if (moved) {
            await rename(aside, target).catch(() => undefined);
        }
        throw error;
    }
}

/** On Windows a virus scanner can hold a new file open for a moment. */
async function renameWhenFree(
    from: string,
    to: string,
    signal?: AbortSignal,
    tries = 10
): Promise<void> {
    try {
        await rename(from, to);
    } catch (error) {
        const code = error instanceof Error && 'code' in error ? error.code : undefined;
        if (tries <= 1 || (code !== 'EPERM' && code !== 'EACCES' && code !== 'EBUSY')) {
            throw error;
        }
        await setTimeoutAsync(500, undefined, { signal });
        await renameWhenFree(from, to, signal, tries - 1);
    }
}

const BLOCK = 512;

/**
 * Reads the ustar format of the dictionary build, and refuses everything that the build never
 * writes: links, other entry types, and names that could leave the folder.
 */
async function unpack(
    archive: string,
    dir: string,
    signal?: AbortSignal,
    onProgress?: (bytes: number) => void
): Promise<void> {
    let written = 0;
    const source = createReadStream(archive, { signal });
    const zstd = createZstdDecompress();
    // Not `pipe` alone, which would leave the loop below waiting after a failed read.
    source.on('error', error => zstd.destroy(error));
    source.pipe(zstd);

    let file: FileHandle | undefined;
    let fileBytes = 0;
    let padding = 0;
    let header = Buffer.alloc(0);
    let ended = false;
    const closeFile = async () => {
        await file?.sync();
        await file?.close();
        file = undefined;
    };

    try {
        for await (const chunk of zstd as AsyncIterable<Buffer>) {
            let rest = chunk;

            while (rest.length > 0 && !ended) {
                if (fileBytes > 0) {
                    const part = rest.subarray(0, fileBytes);
                    await file?.appendFile(part);
                    fileBytes -= part.length;
                    written += part.length;
                    onProgress?.(written);
                    rest = rest.subarray(part.length);
                    if (fileBytes === 0) {
                        await closeFile();
                    }
                } else if (padding > 0) {
                    const skipped = Math.min(padding, rest.length);
                    padding -= skipped;
                    rest = rest.subarray(skipped);
                } else {
                    const needed = BLOCK - header.length;
                    header = Buffer.concat([header, rest.subarray(0, needed)]);
                    rest = rest.subarray(needed);
                    if (header.length === BLOCK) {
                        const entry = readHeader(header);
                        header = Buffer.alloc(0);
                        if (entry === undefined) {
                            ended = true;
                        } else if (entry.isDirectory) {
                            await mkdir(path.join(dir, entry.name), { recursive: true });
                        } else {
                            file = await open(path.join(dir, entry.name), 'wx');
                            fileBytes = entry.size;
                            padding = (BLOCK - (entry.size % BLOCK)) % BLOCK;
                            if (fileBytes === 0) {
                                await closeFile();
                            }
                        }
                    }
                }
            }
        }
    } finally {
        await file?.close();
        source.destroy();
        zstd.destroy();
    }
    if (!ended) {
        throw new MichigoError('tokenizer.badArchive');
    }
}

/** The entry of one header block, or undefined for the empty block that ends the archive. */
function readHeader(
    block: Buffer
): { name: string; size: number; isDirectory: boolean } | undefined {
    if (block.every(byte => byte === 0)) {
        return undefined;
    }
    const text = (start: number, end: number) =>
        block.toString('latin1', start, end).replace(/\0.*$/su, '');
    const octal = (start: number, end: number) => {
        const digits = text(start, end).trim();

        return /^[0-7]+$/u.test(digits) ? Number.parseInt(digits, 8) : Number.NaN;
    };
    const type = text(156, 157);
    const size = octal(124, 136);
    // The checksum counts its own field as spaces.
    const sum = block.reduce((total, byte, at) => total + (at >= 148 && at < 156 ? 32 : byte), 0);
    const parts = text(0, 100)
        .split('/')
        .filter(part => part !== '' && part !== '.');

    if (
        text(257, 263) !== 'ustar' ||
        octal(148, 156) !== sum ||
        (type !== '0' && type !== '5') ||
        !Number.isSafeInteger(size) ||
        (type === '5' && size !== 0) ||
        (type === '0' && parts.length === 0) ||
        // The build has short names only, so a long one never needs the prefix field.
        text(345, 500) !== '' ||
        text(0, 1) === '/' ||
        !parts.every(part => /^[A-Za-z0-9_][\w.-]*$/u.test(part))
    ) {
        throw new MichigoError('tokenizer.badArchive');
    }

    return { name: parts.join('/'), size, isDirectory: type === '5' };
}
