import { constants } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import path from 'node:path';
import { buffer } from 'node:stream/consumers';

import { MichigoError } from '@michigo/core';
import { SOURCE_TITLE_MAX_LENGTH, isTitle } from '@michigo/core/schemas';

import type { NewSource } from './sources';
import { SOURCE_EXTENSIONS } from './text/importers';

export const SOURCE_FILE_MAX_BYTES = 20 * 1024 * 1024;

// Windows has neither. There `lstat` alone tells a link, and no path names a pipe.
const OPEN_FLAGS = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);

/**
 * Whether a path of the page can name what the learner chose. Windows would connect to the server that
 * a path such as \\server\share names. A chosen file starts with a drive there, and with a slash
 * elsewhere.
 */
export const isLocalPath = (file: string): boolean =>
    path.isAbsolute(file) && path.normalize(file) === file && !file.startsWith('\\');

/**
 * Reads the file of a new Source and names the Source after it. The path comes from the page, so
 * anything but a regular file in a format that Michigo reads is refused, before it is opened. Fails
 * with `source.unreadable`, `source.format` or `source.fileTooLarge`.
 */
export async function readSourceFile(file: string): Promise<Pick<NewSource, 'title' | 'input'>> {
    if (!isLocalPath(file)) {
        throw new MichigoError('source.unreadable');
    }
    if (!SOURCE_EXTENSIONS.has(path.extname(file).toLowerCase())) {
        throw new MichigoError('source.format');
    }
    try {
        // Not `stat`, which follows a link to a file that the learner did not choose.
        const stats = await lstat(file);

        if (stats.size > SOURCE_FILE_MAX_BYTES) {
            throw new MichigoError('source.fileTooLarge');
        }
        // A folder can have such a name too, and a pipe would never end.
        if (!stats.isFile()) {
            throw new MichigoError('source.unreadable');
        }
        const fileName = path.basename(file);

        return { title: titleOf(fileName), input: { content: await contentOf(file), fileName } };
    } catch (error) {
        throw error instanceof MichigoError
            ? error
            : new MichigoError('source.unreadable', { cause: error });
    }
}

/** Checks again what it opened, because the file can change after the first look and while it is read. */
export async function contentOf(file: string): Promise<Uint8Array> {
    await using handle = await open(file, OPEN_FLAGS);

    if (!(await handle.stat()).isFile()) {
        throw new MichigoError('source.unreadable');
    }
    // `end` counts from 0, so this reads one byte more than the limit.
    const content = await buffer(
        handle.createReadStream({ end: SOURCE_FILE_MAX_BYTES, autoClose: false })
    );

    if (content.length > SOURCE_FILE_MAX_BYTES) {
        throw new MichigoError('source.fileTooLarge');
    }

    return content;
}

/** The name without its extension. macOS hands over ガ as two characters, and the title has one. */
export function titleOf(fileName: string): string {
    const name = path.parse(fileName).name.normalize('NFC').trim();

    return isTitle(cut(name)) ? cut(name) : cut(fileName.trim());
}

/** Not through a character. */
export function cut(name: string): string {
    return name.slice(0, SOURCE_TITLE_MAX_LENGTH).replace(/[\uD800-\uDBFF]$/u, '');
}
