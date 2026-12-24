/** Why a selection of files is refused before the preview, with what the message names. */
export type Refusal =
    | { kind: 'archive'; file: string }
    | { kind: 'tooMany' }
    | { kind: 'tooLarge' }
    | { kind: 'nothing' }
    | { kind: 'fileTooLarge' | 'unsafe'; file: string }
    | { kind: 'unreadable'; file: string }
    /** Only main can tell these, after it read the file. */
    | { kind: 'format' | 'noJapanese' | 'tooLong'; file: string }
    | { kind: 'several' }
    | { kind: 'failed'; code: string };

const megabyte = 1024 * 1024;
const limits = { files: 2000, total: 1024 * megabyte, file: 20 * megabyte };
// Archives other than zip, which Michigo cannot open.
const otherArchive = /\.(rar|7z|tar|gz|tgz|bz2|xz)$/i;

/**
 * Checks a selection against the limits of an import, in the order the learner can fix them,
 * or returns undefined for a selection that goes on to the preview.
 * shortcut: checks names and sizes in the renderer, until main reads the files and refuses them.
 */
export function refusalOf(
    files: readonly { name: string; size: number }[],
    /** Folders dropped beside the files, which their own import reads. */
    folders = 0
): Refusal | undefined {
    const archive = files.find(file => otherArchive.test(file.name));
    const large = files.find(file => file.size > limits.file);
    const total = files.reduce((sum, file) => sum + file.size, 0);

    if (archive !== undefined) {
        return { kind: 'archive', file: archive.name };
    }
    if (files.length > limits.files) {
        return { kind: 'tooMany' };
    }
    if (total > limits.total) {
        return { kind: 'tooLarge' };
    }
    if (large !== undefined) {
        return { kind: 'fileTooLarge', file: large.name };
    }
    // One empty file has no text to read; several go on, and the run reports the empty ones.
    if (folders === 0 && files.length === 1 && files[0]?.size === 0) {
        return { kind: 'unreadable', file: files[0].name };
    }

    return undefined;
}
