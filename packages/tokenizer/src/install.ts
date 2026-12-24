import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { setTimeout as setTimeoutAsync } from 'node:timers/promises';
import { createZstdDecompress } from 'node:zlib';

import { MichigoError } from '@michigo/core';
import { unpackTar } from 'modern-tar/fs';

export interface InstallOptions {
    /** The `tar.zst` of the build. The caller has checked its hash. */
    readonly archive: string;
    /** Holds one folder for each build, and nothing else. */
    readonly root: string;
    /** The name of the build, and so of its folder. */
    readonly name: string;
    /** An abort rejects with the signal's reason, and leaves the other builds as they are. */
    readonly signal?: AbortSignal;
    /** The unpacked bytes so far. The headers of the archive count too, so it ends a little above the size of the files. */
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
        // A folder that is there is a broken one. Aside first, because a delete is not one step.
        const aside = path.join(root, `${LEFTOVER}${randomUUID()}`);
        await whenFree(() => rename(target, aside), signal).catch((error: unknown) => {
            if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
                throw error;
            }
        });
        await whenFree(() => rename(temporary, target), signal);
    } catch (error) {
        await removeLeftovers(root);
        signal?.throwIfAborted();
        if (error instanceof MichigoError) {
            throw error;
        }
        // Only a failed call to the system has a `syscall`. The others come from the decompressor and
        // the tar reader. The archive is the one file that is read, so a bad sector needs a new copy.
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

/** On Windows a virus scanner can hold a new file open for a moment. */
async function whenFree<T>(action: () => Promise<T>, signal?: AbortSignal, tries = 10): Promise<T> {
    try {
        return await action();
    } catch (error) {
        const code = error instanceof Error && 'code' in error ? error.code : undefined;
        if (tries <= 1 || (code !== 'EPERM' && code !== 'EACCES' && code !== 'EBUSY')) {
            throw error;
        }
        await setTimeoutAsync(500, undefined, { signal });

        return whenFree(action, signal, tries - 1);
    }
}

/** Unpacks files and folders, and refuses every other entry: the build writes no links. */
async function unpack(
    archive: string,
    dir: string,
    signal?: AbortSignal,
    onProgress?: (bytes: number) => void
): Promise<void> {
    await pipeline(
        createReadStream(archive),
        createZstdDecompress(),
        async function* count(chunks: AsyncIterable<Buffer>) {
            let bytes = 0;

            for await (const chunk of chunks) {
                yield chunk;
                bytes += chunk.length;
                onProgress?.(bytes);
            }
        },
        unpackTar(dir, {
            strict: true,
            filter({ type }) {
                if (type !== 'file' && type !== 'directory') {
                    throw new MichigoError('tokenizer.badArchive');
                }

                return true;
            },
            // The build dates every file 1970, and Windows can refuse that date on a FAT disk.
            map: ({ mtime: _, ...header }) => header
        }),
        { signal }
    );
    // Before the rename, or a power cut can leave a complete folder with empty files.
    for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
        if (entry.isFile()) {
            signal?.throwIfAborted();
            const file = await whenFree(
                () => open(path.join(entry.parentPath, entry.name), 'r+'),
                signal
            );

            try {
                await file.sync();
            } finally {
                await file.close();
            }
        }
    }
}
