import { randomUUID } from 'node:crypto';
import { readdir, rm, stat, statfs } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as setTimeoutAsync } from 'node:timers/promises';

import { type Logger, MichigoError } from '@michigo/core';
import type { TokenizerState } from '@michigo/core/schemas';
import { type Fetch, download } from '@michigo/manifest';
import {
    type TokenizerArchive,
    type TokenizerBuild,
    installDictionary,
    removeLeftovers
} from '@michigo/tokenizer';

import { type StateStream, createStateStream } from './state-stream';
import { tokenizerRoot } from './tokenizer';

export interface TokenizerSetupOptions {
    readonly dataDir: string;
    /** Without an `archive`, the app asks for no dictionary. */
    readonly build: Pick<TokenizerBuild, 'name' | 'archive'>;
    /** The addresses of the archive, which each attempt reads again. */
    readonly urls: (
        archive: TokenizerArchive,
        log: Logger,
        signal: AbortSignal
    ) => Promise<readonly string[]>;
    readonly fetch: Fetch;
    readonly log: Logger;
}

export interface TokenizerSetup extends Pick<StateStream<TokenizerState>, 'subscribe'> {
    /** Looks for the dictionary, and downloads it when it is missing. A repeat while it runs does nothing. */
    readonly start: () => Promise<void>;
    /** Ends a download, which the next start resumes. */
    readonly stop: () => Promise<void>;
    /** The name of the installed build, or undefined. */
    readonly installed: () => string | undefined;
}

const PROGRESS_MS = 250;
/** An attempt that fails at once stays on screen for this long, or a retry would show no change. */
const ATTEMPT_MS = 300;

/** Keeps the Tokenizer dictionary of this version of Michigo installed. */
export function createTokenizerSetup(options: TokenizerSetupOptions): TokenizerSetup {
    const { dataDir, build, urls, fetch } = options;
    const { archive } = build;
    const root = tokenizerRoot(dataDir);
    const downloads = path.join(dataDir, 'downloads', 'tokenizer');
    const states = createStateStream<TokenizerState>({ state: 'checking' });
    const stopping = new AbortController();
    let running: Promise<void> | undefined;
    let installed = false;

    async function run(): Promise<void> {
        const progress = { update: false, doneBytes: 0, totalBytes: archive?.size ?? 1 };
        const log = withAction(options.log, randomUUID());
        const start = performance.now();
        const durationMs = () => Math.round(performance.now() - start);
        let shown = 0;
        let first: { bytes: number; at: number } | undefined;
        const show = (state: 'downloading' | 'installing', doneBytes: number, seconds?: number) => {
            progress.doneBytes = doneBytes;
            if (performance.now() - shown >= PROGRESS_MS) {
                shown = performance.now();
                states.set({ state, ...progress, secondsLeft: seconds });
            }
        };

        try {
            const builds = await foldersIn(root);
            installed = builds.includes(build.name);
            if (archive === undefined || installed) {
                states.set({ state: 'ready' });
                if (installed) {
                    // What an install that was cut off, or an older version of Michigo, left here.
                    await removeLeftovers(root, build.name);
                    await rm(downloads, { recursive: true, force: true }).catch(() => undefined);
                }

                return;
            }
            const { size, unpackedSize, sha256 } = archive;
            // The hash in the name: another archive never passes for this one.
            const target = path.join(downloads, `${sha256}.tar.zst`);
            // Another build is there: the learner has used Michigo before.
            progress.update = builds.some(name => !name.startsWith('tmp-'));
            await removeOtherFiles(downloads, sha256);
            progress.doneBytes = await keptBytes(downloads, sha256);
            states.set({ state: 'downloading', ...progress });
            await removeLeftovers(root);
            stopping.signal.throwIfAborted();

            // Only a whole, checked file gets this name. An unpack that was cut off left it here.
            if (!(await exists(target))) {
                await download({
                    file: {
                        id: 'tokenizer',
                        urls: [...(await urls(archive, log, stopping.signal))],
                        size,
                        sha256
                    },
                    dir: downloads,
                    target,
                    extraBytes: unpackedSize,
                    fetch,
                    log,
                    signal: stopping.signal,
                    onProgress: doneBytes => {
                        // A host that starts again from the first byte starts the count again too.
                        if (first === undefined || doneBytes < first.bytes) {
                            first = { bytes: doneBytes, at: performance.now() };
                        }
                        show('downloading', doneBytes, secondsLeft(first, doneBytes, size));
                    }
                });
            }
            // The unpack must not fill a disk that it does not fit on.
            if ((await freeBytes(dataDir)) < unpackedSize) {
                progress.doneBytes = size;
                throw new MichigoError('download.noSpace');
            }
            progress.totalBytes = unpackedSize;
            shown = 0;
            show('installing', 0);
            await installDictionary({
                archive: target,
                root,
                name: build.name,
                signal: stopping.signal,
                onProgress: doneBytes => {
                    show('installing', Math.min(doneBytes, unpackedSize));
                }
            });
            installed = true;
            await rm(downloads, { recursive: true, force: true }).catch(() => undefined);
            log.info('tokenizer', 'tokenizer.install.end', {
                build: build.name,
                durationMs: durationMs()
            });
            states.set({ state: 'ready' });
        } catch (error) {
            if (stopping.signal.aborted) {
                log.info('tokenizer', 'tokenizer.install.stopped', { durationMs: durationMs() });

                return;
            }
            log.error('tokenizer', 'tokenizer.install.failed', { durationMs: durationMs() }, error);
            const code = error instanceof MichigoError ? error.message : 'tokenizer.failed';
            if (code === 'tokenizer.badArchive') {
                // The disk changed it after the check, so the next attempt needs a new one.
                await rm(downloads, { recursive: true, force: true }).catch(() => undefined);
            }
            const kept = await keptBytes(downloads, archive?.sha256);
            await setTimeoutAsync(Math.max(0, ATTEMPT_MS - durationMs()));
            states.set({
                state: 'failed',
                code,
                update: progress.update,
                // What a retry does not download again.
                doneBytes: kept,
                totalBytes: archive?.size ?? 1,
                ...(code === 'download.noSpace' &&
                    archive !== undefined && {
                        disk: {
                            neededBytes: archive.size - kept + archive.unpackedSize,
                            freeBytes: await freeBytes(dataDir).catch(() => 0)
                        }
                    })
            });
        }
    }

    return {
        subscribe: states.subscribe,
        async start() {
            running ??= run().finally(() => {
                running = undefined;
            });
            await running;
        },
        async stop() {
            stopping.abort();
            await running;
        },
        installed: () => (installed ? build.name : undefined)
    };
}

/** At the mean speed of this attempt, once it ran long enough to tell. */
export function secondsLeft(
    first: { readonly bytes: number; readonly at: number },
    bytes: number,
    size: number,
    now = performance.now()
): number | undefined {
    const elapsed = now - first.at;

    return elapsed < 2000 || bytes <= first.bytes
        ? undefined
        : Math.round(((size - bytes) / (bytes - first.bytes)) * (elapsed / 1000));
}

function withAction(log: Logger, actionId: string): Logger {
    return {
        info: (scope, event, fields) => {
            log.info(scope, event, { actionId, ...fields });
        },
        warn: (scope, event, fields, error) => {
            log.warn(scope, event, { actionId, ...fields }, error);
        },
        error: (scope, event, fields, error) => {
            log.error(scope, event, { actionId, ...fields }, error);
        }
    };
}

/** The builds, without files such as `.DS_Store`. */
async function foldersIn(root: string): Promise<string[]> {
    try {
        const entries = await readdir(root, { withFileTypes: true });

        return entries.filter(entry => entry.isDirectory()).map(entry => entry.name);
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
            return [];
        }
        // Before 384 MB arrive that nothing can save.
        throw new MichigoError('download.notSaved', { cause: error });
    }
}

/** Deletes the files of other archives, which an older version of Michigo left. */
async function removeOtherFiles(dir: string, sha256: string): Promise<void> {
    const files = await readdir(dir).catch((): string[] => []);

    await Promise.allSettled(
        files
            .filter(file => !file.startsWith(sha256))
            .map(async file => rm(path.join(dir, file), { force: true }))
    );
}

/** The bytes of the archive on this disk, whole or not. */
async function keptBytes(dir: string, sha256 = ''): Promise<number> {
    const files = await readdir(dir).catch((): string[] => []);
    const file = files.find(name => name.startsWith(sha256));

    return file === undefined
        ? 0
        : stat(path.join(dir, file)).then(
              ({ size }) => size,
              () => 0
          );
}

async function exists(file: string): Promise<boolean> {
    return stat(file).then(
        () => true,
        () => false
    );
}

async function freeBytes(dir: string): Promise<number> {
    const { bavail, bsize } = await statfs(dir);

    return bavail * bsize;
}
