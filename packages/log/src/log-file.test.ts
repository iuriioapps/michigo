import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it as base, vi } from 'vitest';

import { LOG_FILE_MAX_QUEUED_LINES, createLogFile } from './log-file';

// A fresh folder per test, removed after it.
// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dir', async ({}, { onCleanup }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-log-'));
    onCleanup(() => rm(dir, { recursive: true, force: true }));

    return dir;
});

describe('createLogFile', () => {
    it('appends lines in the order they were written, creating the folder', async ({
        dir: parent
    }) => {
        const dir = path.join(parent, 'logs');
        const file = createLogFile(dir);

        file.write('one\n');
        file.write('two\n');
        await file.flushed();

        expect(await readFile(path.join(dir, 'michigo.log'), 'utf8')).toBe('one\ntwo\n');
    });

    it('keeps at most the given number of files, none above the size limit', async ({ dir }) => {
        const file = createLogFile(dir, { maxBytes: 100, files: 3 });

        for (let index = 0; index < 50; index += 1) {
            file.write(`${'x'.repeat(20)}${String(index).padStart(3, '0')}\n`);
        }
        await file.flushed();

        const names = (await readdir(dir)).toSorted();
        expect(names).toEqual(['michigo.1.log', 'michigo.2.log', 'michigo.log']);
        for (const name of names) {
            expect((await stat(path.join(dir, name))).size).toBeLessThanOrEqual(100);
        }
        // The newest line is in the current file, and the oldest are gone.
        expect(await readFile(path.join(dir, 'michigo.log'), 'utf8')).toContain('x049\n');
        expect(await readFile(path.join(dir, 'michigo.2.log'), 'utf8')).not.toContain('x000\n');
    });

    it('counts the size of a file left by an earlier run', async ({ dir }) => {
        const first = createLogFile(dir, { maxBytes: 10, files: 2 });
        first.write('12345678\n');
        await first.flushed();

        const second = createLogFile(dir, { maxBytes: 10, files: 2 });
        second.write('abc\n');
        await second.flushed();

        expect(await readFile(path.join(dir, 'michigo.1.log'), 'utf8')).toBe('12345678\n');
        expect(await readFile(path.join(dir, 'michigo.log'), 'utf8')).toBe('abc\n');
    });

    it('drops lines instead of growing the file when it cannot rotate', async ({ dir }) => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        // A folder in the place of the oldest file makes the rotation fail: `rm` refuses a folder.
        await mkdir(path.join(dir, 'michigo.1.log', 'blocked'), { recursive: true });
        const file = createLogFile(dir, { maxBytes: 10, files: 2 });

        for (let index = 0; index < 20; index += 1) {
            file.write('123456\n');
        }
        await file.flushed();

        expect((await stat(path.join(dir, 'michigo.log'))).size).toBeLessThanOrEqual(10);
        expect(error).toHaveBeenCalledWith('Michigo could not write its log', expect.any(Error));
    });

    it('drops the queued lines when the folder cannot be made, and tries again on the next line', async ({
        dir: parent
    }) => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const dir = path.join(parent, 'logs');
        await writeFile(dir, 'a file, not a folder');
        const file = createLogFile(dir);

        file.write('lost\n');
        await file.flushed();
        expect(error).toHaveBeenCalledOnce();

        await rm(dir);
        file.write('kept\n');
        await file.flushed();
        expect(await readFile(path.join(dir, 'michigo.log'), 'utf8')).toBe('kept\n');
    });

    it('drops new lines once too many wait for the disk, so a flood cannot exhaust memory', async ({
        dir
    }) => {
        const file = createLogFile(dir);

        for (let index = 0; index < LOG_FILE_MAX_QUEUED_LINES + 5; index += 1) {
            file.write(`${String(index)}\n`);
        }
        await file.flushed();

        // The first line leaves the queue at once, so one more than the limit gets through.
        const written = (await readFile(path.join(dir, 'michigo.log'), 'utf8'))
            .trimEnd()
            .split('\n');
        expect(written).toHaveLength(LOG_FILE_MAX_QUEUED_LINES + 1);
        expect(written.at(-1)).toBe(String(LOG_FILE_MAX_QUEUED_LINES));
    });
});
