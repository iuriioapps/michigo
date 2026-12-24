import { BATCH_MAX_FILES } from '@michigo/core/schemas';

/** Why a selection of files is not imported, with what the message names. */
export type Refusal =
    | { kind: 'archive'; file: string }
    | { kind: 'unreadable'; file: string }
    /** Only main can tell these, after it read the selection. */
    | { kind: 'tooMany' | 'tooLarge' | 'nothing' }
    | { kind: 'fileTooLarge' | 'unsafe' | 'format' | 'noJapanese' | 'tooLong'; file: string }
    | { kind: 'failed'; code: string };

// Archives other than zip, which Michigo cannot open.
const otherArchive = /\.(rar|7z|tar|gz|tgz|bz2|xz)$/i;

/** What the names and the sizes say before main reads the selection, or undefined. */
export function refusalOf(
    files: readonly { name: string; size: number }[],
    /** Folders chosen beside the files. */
    folders = 0
): Refusal | undefined {
    const archive = files.find(file => otherArchive.test(file.name));

    if (archive !== undefined) {
        return { kind: 'archive', file: archive.name };
    }
    if (files.length + folders > BATCH_MAX_FILES) {
        return { kind: 'tooMany' };
    }
    // One empty file has no text to read. Several go on, and the preview lists the empty ones.
    if (folders === 0 && files.length === 1 && files[0]?.size === 0) {
        return { kind: 'unreadable', file: files[0].name };
    }

    return undefined;
}
