import { appendFile, mkdir, open, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';

export const LOG_FILE_MAX_BYTES = 5 * 1024 * 1024;
export const LOG_FILE_COUNT = 3;
/** Lines waiting for the disk beyond this are dropped, so a flood cannot exhaust memory. */
export const LOG_FILE_MAX_QUEUED_LINES = 10_000;

// Enough for the last lines of a file at more than 2 KB each, without reading all 5 MB of it.
const TAIL_MAX_BYTES = 512 * 1024;

export interface LogFile {
    write(line: string): void;
    /** Settles once every line written so far is on disk. */
    flushed(): Promise<void>;
    /** The last lines, oldest first and at most `count`, also from before a rotation. */
    tail(count: number): Promise<string[]>;
}

/**
 * `michigo.log` in `dir`, with older lines in `michigo.1.log`, `michigo.2.log`
 * and so on. Writes are async and in order, so the main thread never blocks.
 */
export function createLogFile(
    dir: string,
    { maxBytes = LOG_FILE_MAX_BYTES, files = LOG_FILE_COUNT } = {}
): LogFile {
    const nameOf = (index: number) =>
        path.join(dir, index === 0 ? 'michigo.log' : `michigo.${String(index)}.log`);
    const queue: string[] = [];
    let size: number | undefined;
    let draining: Promise<void> = Promise.resolve();
    let idle = true;

    async function rotate(): Promise<void> {
        await rm(nameOf(files - 1), { force: true });
        for (let index = files - 2; index >= 0; index -= 1) {
            // A missing older file is normal. Any other failure stops this write, so the file cannot grow past the limit.
            await rename(nameOf(index), nameOf(index + 1)).catch((error: unknown) => {
                if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
                    throw error;
                }
            });
        }
    }

    async function drain(): Promise<void> {
        // One append per batch of lines that fits, instead of one per line. A failure
        // loses only the batch taken here, never the lines written while it ran.
        while (queue.length > 0) {
            const batch = queue.splice(0);

            if (size === undefined) {
                await mkdir(dir, { recursive: true });
                size = await stat(nameOf(0)).then(
                    stats => stats.size,
                    () => 0
                );
            }

            let chunk = '';
            let chunkBytes = 0;

            for (const line of batch) {
                const bytes = Buffer.byteLength(line);

                if (size + chunkBytes > 0 && size + chunkBytes + bytes > maxBytes) {
                    if (chunk !== '') {
                        await appendFile(nameOf(0), chunk);
                    }
                    await rotate();
                    size = 0;
                    chunk = '';
                    chunkBytes = 0;
                }
                chunk += line;
                chunkBytes += bytes;
            }
            await appendFile(nameOf(0), chunk);
            size += chunkBytes;
        }
    }

    function kick(): void {
        if (!idle) {
            return;
        }
        idle = false;
        draining = drain()
            // A failing log must never take the app down, or log its own failure in a loop.
            .catch((error: unknown) => {
                // The failed batch is lost: retrying it could loop forever.
                console.error('Michigo could not write its log', error);
            })
            .finally(() => {
                idle = true;
                // A line can arrive after the loop ended but before this callback ran.
                if (queue.length > 0) {
                    kick();
                }
            });
    }

    async function flushed(): Promise<void> {
        // A drain that finds new lines at its end starts the next one.
        let current: Promise<void>;
        do {
            current = draining;
            await current;
        } while (current !== draining);
    }

    return {
        write(line) {
            if (queue.length < LOG_FILE_MAX_QUEUED_LINES) {
                queue.push(line);
                kick();
            }
        },
        flushed,
        async tail(count) {
            await flushed();
            const lines: string[] = [];

            for (let index = 0; index < files && lines.length < count; index += 1) {
                const end = await lastLines(nameOf(index));

                lines.unshift(...end.lines.slice(lines.length - count));
                // An older file would leave a hole where this one was not read.
                if (!end.whole) {
                    break;
                }
            }

            return lines;
        }
    };
}

/** The lines in the last part of a file, and whether that is the `whole` file. */
async function lastLines(file: string): Promise<{ lines: string[]; whole: boolean }> {
    let handle;
    try {
        handle = await open(file);
    } catch (error) {
        // A first run has no older files.
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
            return { lines: [], whole: true };
        }
        throw error;
    }
    try {
        const { size } = await handle.stat();
        const start = Math.max(0, size - TAIL_MAX_BYTES);
        const { buffer, bytesRead } = await handle.read({
            buffer: Buffer.alloc(size - start),
            position: start
        });
        const lines = buffer.toString('utf8', 0, bytesRead).split('\n');

        // The first line is cut unless the read began with the file, and the last one is empty.
        return { lines: lines.slice(start === 0 ? 0 : 1, -1), whole: start === 0 };
    } finally {
        await handle.close();
    }
}
