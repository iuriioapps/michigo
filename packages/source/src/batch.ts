import { createHash } from 'node:crypto';
import { lstat, readdir } from 'node:fs/promises';
import path from 'node:path';

import { MichigoError } from '@michigo/core';
import { type BatchPlan, isTitle } from '@michigo/core/schemas';

import { SOURCE_FILE_MAX_BYTES, contentOf, cut, isLocalPath, titleOf } from './file';
import type { NewSource } from './sources';
import { SOURCE_EXTENSIONS } from './text/importers';
import { readSource } from './text/read';
import { ARCHIVE_MAX_ENTRIES, type OpenZip, openZip } from './zip';

export const BATCH_MAX_FILES = 2000;
export const BATCH_MAX_BYTES = 1024 ** 3;
/** Text packs to a tenth. Only a bomb packs to less than this, and a small one does no harm. */
const RATIO_LIMIT = 200;
const RATIO_FREE_BYTES = 1024 ** 2;

type Planned = BatchPlan['files'][number];
type Skipped = BatchPlan['skipped'][number];
type Refusal = NonNullable<BatchPlan['refused']>;

/** One file of the selection that has the name of a Source. */
interface Candidate {
    readonly id: string;
    readonly parts: readonly string[];
    readonly size: number;
    /** Missing for a file that is not in a zip. */
    readonly packed?: { readonly size: number; readonly zip: string };
    read(): Promise<Uint8Array>;
}

interface Expanded {
    readonly candidates: Candidate[];
    readonly skipped: Skipped[];
    /** Open as long as their files are read. */
    readonly zips: OpenZip[];
    /** The entries of every folder, also those that Michigo does not read. */
    seen: number;
    readonly signal: AbortSignal | undefined;
}

class RefusedError extends Error {
    readonly refusal: Refusal;

    constructor(refusal: Refusal) {
        super(refusal.kind);
        this.refusal = refusal;
    }
}

export interface PlanOptions {
    readonly signal?: AbortSignal;
    readonly onProgress?: (done: number, total: number) => void;
}

/**
 * Reads the files, folders and zips that the learner chose and says what an import would make of them.
 * It reads whole files, so it does not belong on the main thread. The paths come from the page.
 * The signal stops it between two files, and only the end of its worker stops it in one.
 */
export async function planBatch(
    paths: readonly string[],
    { signal, onProgress }: PlanOptions = {}
): Promise<BatchPlan> {
    const files: Planned[] = [];

    try {
        using batch = await openBatch(paths, signal);

        for (const [done, candidate] of batch.candidates.entries()) {
            signal?.throwIfAborted();
            onProgress?.(done, batch.candidates.length);
            const planned = await plan(candidate);

            if ('reason' in planned) {
                batch.skipped.push(planned);
            } else {
                files.push(planned);
            }
        }
        signal?.throwIfAborted();

        return { files, skipped: batch.skipped };
    } catch (error) {
        if (error instanceof RefusedError) {
            return { files: [], skipped: [], refused: error.refusal };
        }
        throw error;
    }
}

/** A file of the plan that the learner chose, by its id and its hash. */
export type ChosenFile = Pick<Planned, 'id' | 'hash'>;

export type BatchFile = { readonly id: string } & (
    | (Pick<NewSource, 'title' | 'input'> & Pick<Planned, 'group'>)
    /** Why the file cannot be read any more: `source.unreadable` or `source.changed`. */
    | { readonly code: `source.${string}` }
);

/**
 * Reads the chosen files of a plan again, in their order and each one only when it is asked for. The
 * files can change after the learner saw the plan, so each one is compared with it.
 */
export async function* readBatch(
    paths: readonly string[],
    chosen: readonly ChosenFile[]
): AsyncGenerator<BatchFile, void> {
    using batch = await openBatch(paths).catch((error: unknown) => {
        // The selection was within the limits when it was planned.
        throw error instanceof RefusedError ? new MichigoError('source.changed') : error;
    });
    const candidates = new Map(batch.candidates.map(candidate => [candidate.id, candidate]));

    for (const { id, hash } of chosen) {
        const candidate = candidates.get(id);
        const content = await candidate?.read().catch(() => undefined);

        if (candidate === undefined || content === undefined) {
            yield { id, code: 'source.unreadable' };
        } else if (hashOf(content) === hash) {
            const fileName = candidate.parts.at(-1) ?? '';

            yield {
                id,
                title: titleOf(fileName),
                ...groupOf(candidate.parts),
                input: { content, fileName }
            };
        } else {
            yield { id, code: 'source.changed' };
        }
    }
}

/** Lists the files of a selection in the order of the import. The zips stay open as long as it does. */
async function openBatch(
    paths: readonly string[],
    signal?: AbortSignal
): Promise<Expanded & Disposable> {
    const expanded: Expanded = { candidates: [], skipped: [], zips: [], seen: 0, signal };
    const close = () => {
        for (const zip of expanded.zips) {
            zip[Symbol.dispose]();
        }
    };

    try {
        for (const [index, chosen] of paths.entries()) {
            signal?.throwIfAborted();
            await expand(chosen, String(index), paths.length === 1, expanded);
        }
        checkLimits(expanded.candidates);
        expanded.candidates.sort(byPath);

        return Object.assign(expanded, { [Symbol.dispose]: close });
    } catch (error) {
        close();
        throw error;
    }
}

/** Adds the files of one chosen item. A single folder or zip is the root, and one of several is a group. */
async function expand(chosen: string, id: string, alone: boolean, into: Expanded): Promise<void> {
    const name = path.basename(chosen).normalize('NFC');
    const stats = isLocalPath(chosen) ? await lstat(chosen).catch(() => undefined) : undefined;

    if (stats?.isDirectory()) {
        await expandFolder(chosen, id, alone ? [] : [name], into);
    } else if (stats?.isSymbolicLink()) {
        into.skipped.push({ path: name, reason: 'link' });
    } else if (!stats?.isFile()) {
        into.skipped.push({ path: name, reason: 'unreadable' });
    } else if (path.extname(name).toLowerCase() === '.zip') {
        await expandZip(chosen, id, alone ? [] : [path.parse(name).name], into);
    } else {
        add(into, { id, parts: [name], size: stats.size, read: () => contentOf(chosen) });
    }
}

async function expandFolder(
    folder: string,
    id: string,
    parts: readonly string[],
    into: Expanded
): Promise<void> {
    const open = [{ folder, id, parts }];

    for (const { folder: current, id: parent, parts: above } of open) {
        into.signal?.throwIfAborted();
        const entries = await readdir(current, { withFileTypes: true }).catch(() => undefined);

        if (entries === undefined) {
            into.skipped.push({
                path: above.join('/') || path.basename(current),
                reason: 'unreadable'
            });
            continue;
        }
        into.seen += entries.length;
        if (into.seen > ARCHIVE_MAX_ENTRIES) {
            throw new RefusedError({ kind: 'tooMany' });
        }

        for (const entry of entries) {
            const file = path.join(current, entry.name);
            const below = [...above, entry.name.normalize('NFC')];
            const place = `${parent}/${entry.name}`;

            if (isHidden(entry.name)) {
                continue;
            }
            if (entry.isDirectory()) {
                open.push({ folder: file, id: place, parts: below });
            } else if (entry.isFile()) {
                const { size } = isCandidate(entry.name)
                    ? await lstat(file).catch(() => ({ size: 0 }))
                    : { size: 0 };
                add(into, { id: place, parts: below, size, read: () => contentOf(file) });
            } else {
                into.skipped.push({ path: below.join('/'), reason: 'link' });
            }
        }
    }
}

async function expandZip(
    file: string,
    id: string,
    parts: readonly string[],
    into: Expanded
): Promise<void> {
    const name = path.basename(file).normalize('NFC');
    const zip = await openZip(file).catch((error: unknown) => {
        switch (error instanceof MichigoError ? error.message : '') {
            case 'source.archiveTooManyFiles': {
                throw new RefusedError({ kind: 'tooMany' });
            }
            case 'source.archiveUnsafe': {
                throw new RefusedError({ kind: 'unsafe', file: name });
            }
            default: {
                return undefined;
            }
        }
    });

    if (zip === undefined) {
        into.skipped.push({ path: name, reason: 'unreadable' });

        return;
    }
    into.zips.push(zip);
    const files = zip.files
        .map(entry => ({ entry, inside: entry.path.normalize('NFC').split('/') }))
        .filter(({ inside }) => !inside.some(isHidden));
    const [first] = files;
    // Most programs pack a folder as that folder, and then it is the root.
    const wrapped = files.every(
        ({ inside }) => inside.length > 1 && inside[0] === first?.inside[0]
    );

    for (const [index, { entry, inside }] of files.entries()) {
        const below = [...parts, ...inside.slice(wrapped ? 1 : 0)];

        if (entry.link) {
            into.skipped.push({ path: below.join('/'), reason: 'link' });
        } else if (entry.encrypted && isCandidate(entry.path)) {
            into.skipped.push({ path: below.join('/'), reason: 'encrypted' });
        } else {
            add(into, {
                // Two damaged names can look the same.
                id: `${id}/${index}`,
                parts: below,
                size: entry.size,
                packed: { size: entry.packedSize, zip: name },
                read: () => entry.read()
            });
        }
    }
}

const isCandidate = (name: string) => SOURCE_EXTENSIONS.has(path.extname(name).toLowerCase());

/** What the system keeps beside the files. The learner never sees it, so no list names it. */
const isHidden = (name: string) => name.startsWith('.') || name === '__MACOSX';

function add({ candidates, skipped }: Expanded, candidate: Candidate): void {
    if (isCandidate(candidate.parts.at(-1) ?? '')) {
        candidates.push(candidate);
    } else {
        skipped.push({ path: candidate.parts.join('/'), reason: 'format' });
    }
}

/** From the sizes alone, before anything is read or unpacked. */
function checkLimits(candidates: readonly Candidate[]): void {
    if (candidates.length > BATCH_MAX_FILES) {
        throw new RefusedError({ kind: 'tooMany' });
    }
    for (const { parts, size, packed } of candidates) {
        if (size > SOURCE_FILE_MAX_BYTES) {
            throw new RefusedError({ kind: 'fileTooLarge', file: parts.at(-1) ?? '' });
        }
        if (packed !== undefined && size > RATIO_FREE_BYTES && size > packed.size * RATIO_LIMIT) {
            throw new RefusedError({ kind: 'unsafe', file: packed.zip });
        }
    }
    if (candidates.reduce((sum, { size }) => sum + size, 0) > BATCH_MAX_BYTES) {
        throw new RefusedError({ kind: 'tooLarge' });
    }
}

const collator = new Intl.Collator('ja', { numeric: true });

/** 2 before 10, one folder after the other. */
function byPath({ parts: one }: Candidate, { parts: other }: Candidate): number {
    const at = one.findIndex((part, index) => part !== other[index]);
    const [left, right] = [one[at], other[at]];

    if (left === undefined || right === undefined) {
        return one.length - other.length;
    }

    // The collator takes 1 and 01 as the same, and the files of the two folders must not mix.
    return collator.compare(left, right) || (left < right ? -1 : 1);
}

const hashOf = (content: Uint8Array) => createHash('sha256').update(content).digest('hex');

async function plan(candidate: Candidate): Promise<Planned | Skipped> {
    const { id, parts } = candidate;
    const shown = parts.join('/');
    const fileName = parts.at(-1) ?? '';

    try {
        const content = await candidate.read();
        const { format } = readSource({ content, fileName });

        return {
            id,
            path: shown,
            title: titleOf(fileName),
            ...groupOf(parts),
            format,
            size: content.length,
            hash: hashOf(content)
        };
    } catch (error) {
        return { path: shown, reason: reasonOf(error) };
    }
}

function groupOf([folder = '', ...below]: readonly string[]): Pick<Planned, 'group'> {
    const group = cut(folder.trim());

    return below.length > 0 && isTitle(group) ? { group } : {};
}

function reasonOf(error: unknown): Skipped['reason'] {
    switch (error instanceof MichigoError ? error.message : '') {
        case 'source.noJapanese': {
            return 'noJapanese';
        }
        case 'source.tooLong': {
            return 'tooLong';
        }
        default: {
            return 'unreadable';
        }
    }
}
