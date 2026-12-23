import { randomUUID } from 'node:crypto';
import { readdir, rm, stat, statfs } from 'node:fs/promises';
import path from 'node:path';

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
    readonly urls: (archive: TokenizerArchive, log: Logger) => Promise<readonly string[]>;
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

/** Keeps the Tokenizer dictionary of this version of Michigo installed. */
export function createTokenizerSetup(options: TokenizerSetupOptions): TokenizerSetup {
    const { dataDir, build, urls, fetch } = options;
    const { archive } = build;
    const root = tokenizerRoot(dataDir);
    const downloads = path.join(dataDir, 'downloads');
    const states = createStateStream<TokenizerState>({ state: 'checking' });
    const stopping = new AbortController();
    let running: Promise<void> | undefined;
    let installed = false;

    async function run(): Promise<void> {
        const builds = await readdir(root).catch((): string[] => []);
        installed = builds.includes(build.name);
        if (archive === undefined || installed) {
            states.set({ state: 'ready' });

            return;
        }
        const { size, unpackedSize, sha256 } = archive;
        const actionId = randomUUID();
        const log = withAction(options.log, actionId);
        const start = performance.now();
        const durationMs = () => Math.round(performance.now() - start);
        const progress = {
            // Another build is there: the learner has used Michigo before.
            update: builds.some(name => !name.startsWith('tmp-')),
            doneBytes: 0,
            totalBytes: size
        };
        const target = path.join(downloads, `${build.name}.tar.zst`);
        let shown = 0;

        states.set({ state: 'downloading', ...progress });
        try {
            await removeLeftovers(root);
            // Only a whole, checked file gets this name. An unpack that was cut off left it here.
            if (!(await exists(target))) {
                await download({
                    file: {
                        id: 'tokenizer',
                        urls: [...(await urls(archive, log))],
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
                        progress.doneBytes = doneBytes;
                        if (performance.now() - shown >= PROGRESS_MS) {
                            shown = performance.now();
                            states.set({ state: 'downloading', ...progress });
                        }
                    }
                });
            }
            progress.doneBytes = size;
            states.set({ state: 'installing', ...progress });
            await installDictionary({
                archive: target,
                root,
                name: build.name,
                signal: stopping.signal
            });
        } catch (error) {
            if (stopping.signal.aborted) {
                return;
            }
            const code = error instanceof MichigoError ? error.message : 'tokenizer.failed';
            if (code === 'tokenizer.badArchive') {
                // The disk changed it after the check, so the next attempt needs a new one.
                await rm(target, { force: true }).catch(() => undefined);
                progress.doneBytes = 0;
            }
            log.error('tokenizer', 'tokenizer.install.failed', { durationMs: durationMs() }, error);
            states.set({
                state: 'failed',
                code,
                ...progress,
                // The download deletes such a file.
                ...(code === 'download.wrongHash' && { doneBytes: 0 }),
                ...(code === 'download.noSpace' && {
                    disk: {
                        neededBytes: size - progress.doneBytes + unpackedSize,
                        freeBytes: await freeBytes(dataDir)
                    }
                })
            });

            return;
        }
        installed = true;
        await rm(target, { force: true }).catch(() => undefined);
        log.info('tokenizer', 'tokenizer.install.end', {
            build: build.name,
            durationMs: durationMs()
        });
        states.set({ state: 'ready' });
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
