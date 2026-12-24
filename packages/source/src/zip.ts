import { constants } from 'node:fs';
import { buffer } from 'node:stream/consumers';
import { crc32 } from 'node:zlib';

import { MichigoError } from '@michigo/core';
import { type Entry, type ZipFile, openPromise } from 'yauzl';

/** Folders, and files that Michigo does not read, count too. */
export const ARCHIVE_MAX_ENTRIES = 10_000;
/** The system in the upper byte of `versionMadeBy`. */
const UNIX = 3;
/** In UTF-8 bytes, and in folders with the file itself. */
const PATH_MAX_BYTES = 512;
export const PATH_MAX_DEPTH = 16;

export interface ZippedFile {
    /** Its folders and its name, with `/` between them. */
    readonly path: string;
    /** What the archive claims, in bytes. `read` never gives more. */
    readonly size: number;
    readonly packedSize: number;
    readonly encrypted: boolean;
    /** A link of Unix. Its content is the path it leads to. */
    readonly link: boolean;
    /** Unpacks it in memory. Fails with `source.unreadable`. */
    read(): Promise<Uint8Array>;
}

export interface OpenZip extends Disposable {
    readonly files: readonly ZippedFile[];
}

/**
 * Lists the files of a zip and unpacks none. Fails with `source.unreadable` for a damaged one, with
 * `source.archiveTooManyFiles`, and with `source.archiveUnsafe` when it carries a path that leads out
 * of it or data that its files share: no program packs those by accident.
 */
export async function openZip(file: string): Promise<OpenZip> {
    // The names come as bytes, because Japanese Windows writes them in Shift_JIS and yauzl does not know.
    const zip = await openPromise(file, {
        lazyEntries: true,
        autoClose: false,
        decodeStrings: false
    }).catch(unreadable);

    try {
        return {
            files: await filesOf(zip),
            [Symbol.dispose]() {
                zip.close();
            }
        };
    } catch (error) {
        zip.close();

        return error instanceof MichigoError ? Promise.reject(error) : unreadable(error);
    }
}

async function filesOf(zip: ZipFile): Promise<ZippedFile[]> {
    if (zip.entryCount > ARCHIVE_MAX_ENTRIES) {
        throw new MichigoError('source.archiveTooManyFiles');
    }
    const files = new Map<string, ZippedFile>();
    let packed = 0;

    for await (const entry of zip.eachEntry()) {
        const path = pathOf(entry.fileNameRaw);
        packed += entry.compressedSize;

        // The packed folder itself, `./`.
        if (path === '') {
            continue;
        }
        // Names in an encoding that Michigo does not read can look the same.
        const key = path.includes('\uFFFD') ? entry.fileNameRaw.toString('latin1') : path;

        // A bomb can give the same data to many files.
        if (!isSafe(path, entry.fileNameRaw.length) || files.has(key) || packed > zip.fileSize) {
            throw new MichigoError('source.archiveUnsafe');
        }
        if (!path.endsWith('/')) {
            files.set(key, fileOf(zip, entry, path));
        }
    }

    return [...files.values()];
}

const fileOf = (zip: ZipFile, entry: Entry, path: string): ZippedFile => ({
    path,
    size: entry.uncompressedSize,
    packedSize: entry.compressedSize,
    encrypted: entry.isEncrypted(),
    link:
        entry.versionMadeBy >> 8 === UNIX &&
        ((entry.externalFileAttributes >>> 16) & constants.S_IFMT) === constants.S_IFLNK,
    async read() {
        try {
            // yauzl stops at the size that the archive claims, and does not look at the checksum.
            const content = await buffer(await zip.openReadStreamPromise(entry));

            if (crc32(content) === entry.crc32) {
                return content;
            }
        } catch (error) {
            return unreadable(error);
        }

        return unreadable('checksum');
    }
});

/** Its message can hold a name, so it stays the cause. */
const unreadable = (error: unknown) =>
    Promise.reject(new MichigoError('source.unreadable', { cause: error }));

function pathOf(bytes: Uint8Array): string {
    // Some old programs on Windows write `\` between the folders.
    return textOf(bytes).replaceAll('\\', '/').replace(/^\.\//u, '');
}

function textOf(bytes: Uint8Array): string {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return new TextDecoder('shift_jis').decode(bytes);
    }
}

function isSafe(path: string, bytes: number): boolean {
    const parts = path.replace(/\/$/u, '').split('/');

    return (
        bytes <= PATH_MAX_BYTES &&
        parts.length <= PATH_MAX_DEPTH &&
        !path.includes('\0') &&
        !/^[a-z]:/iu.test(path) &&
        // An empty one is a path that starts at the root, or two slashes.
        !parts.some(part => part === '' || part === '.' || part === '..')
    );
}
