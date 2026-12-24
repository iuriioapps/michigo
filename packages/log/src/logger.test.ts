import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { MichigoError } from '@michigo/core';
import { createLogger } from './logger';

// Absolute on every platform: C:\Users\learner on Windows.
const home = path.resolve('/Users/learner');
const dataDir = path.join(home, 'Library', 'Application Support', 'Michigo');
const show = path.join(home, 'Videos', 'MyShow.srt');

function setup() {
    const lines: string[] = [];
    const logger = createLogger({
        process: 'main',
        write: line => lines.push(line),
        dataDir,
        homeDir: home,
        now: () => Temporal.Instant.from('2026-11-23T09:30:00Z').epochMilliseconds
    });
    const parsed = () =>
        lines.map((line): Record<string, unknown> =>
            z.record(z.string(), z.unknown()).parse(JSON.parse(line))
        );

    return { lines, logger, parsed };
}

function caught(run: () => unknown): unknown {
    try {
        run();
    } catch (error) {
        return error;
    }
    throw new Error('expected a throw');
}

describe('createLogger', () => {
    it("writes one JSON line with the fixed fields first and the caller's fields after", () => {
        const { lines, parsed, logger } = setup();

        logger.info('anki', 'anki.sync.done', { actionId: 'a1', count: 3, durationMs: 12 });

        expect(lines).toHaveLength(1);
        expect(lines[0]?.endsWith('\n')).toBe(true);
        expect(parsed()[0]).toEqual({
            time: '2026-11-23T09:30:00.000Z',
            level: 'info',
            process: 'main',
            scope: 'anki',
            event: 'anki.sync.done',
            actionId: 'a1',
            count: 3,
            durationMs: 12
        });
    });

    it('does not let a field overwrite a fixed field', () => {
        const { parsed, logger } = setup();

        logger.warn('ipc', 'ipc.slow', { level: 'info', process: 'renderer', event: 'x' });

        expect(parsed()[0]).toMatchObject({ level: 'warn', process: 'main', event: 'ipc.slow' });
    });

    it('logs only the name, code and frames of a Node error, never its message or path', async () => {
        const { lines, parsed, logger } = setup();
        // A folder this test knows is missing, never a real file of the machine.
        const error = await readFile(path.join(import.meta.dirname, 'missing', 'MyShow.srt')).catch(
            (cause: unknown) => cause
        );

        logger.error('source', 'source.read.failed', {}, error);

        expect(lines[0]).not.toContain('MyShow');
        expect(parsed()[0]?.['error']).toEqual({
            name: 'Error',
            code: 'ENOENT',
            frames: expect.any(Array)
        });
    });

    it('logs the code and numeric errcode of a SQLite error, never its message', () => {
        const { lines, parsed, logger } = setup();
        using db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE words (spelling TEXT UNIQUE)');
        db.exec("INSERT INTO words VALUES ('猫')");
        const error = caught(() => db.exec("INSERT INTO words VALUES ('猫')"));

        logger.error('storage', 'word.insert.failed', {}, error);

        expect(lines[0]).not.toContain('UNIQUE');
        expect(parsed()[0]?.['error']).toMatchObject({
            name: 'Error',
            code: 'ERR_SQLITE_ERROR',
            errcode: 2067
        });
    });

    it('logs the code behind an error of Michigo, never the message or the path of its cause', async () => {
        const { lines, parsed, logger } = setup();
        const cause: unknown = await readFile(show).catch((error: unknown) => error);

        logger.error('ipc', 'ipc.failed', {}, new MichigoError('words.export', { cause }));

        expect(lines[0]).not.toContain('MyShow');
        expect(parsed()[0]?.['error']).toMatchObject({ message: 'words.export', code: 'ENOENT' });
    });

    it('logs the path and code of each zod issue, never the received value', () => {
        const { lines, parsed, logger } = setup();
        const schema = z.object({ name: z.string(), tags: z.array(z.literal('ok')) });
        const error = caught(() => schema.parse({ name: 42, tags: ['secret-title'] }));

        logger.error('ipc', 'ipc.failed', {}, error);

        expect(lines[0]).not.toContain('secret-title');
        expect(parsed()[0]?.['error']).toEqual({
            name: 'ZodError',
            issueCount: 2,
            issues: [
                { path: 'name', code: 'invalid_type' },
                { path: 'tags.0', code: 'invalid_value' }
            ],
            frames: expect.any(Array)
        });
    });

    it('writes a path part that is not a short name as *, because a record key is received input', () => {
        const { lines, parsed, logger } = setup();
        const schema = z.object({ counts: z.record(z.string(), z.number()) });
        const error = caught(() => schema.parse({ counts: { 'MyShow.srt': 'x', '猫': 'y' } }));

        logger.error('ipc', 'ipc.failed', {}, error);

        expect(lines[0]).not.toContain('MyShow');
        expect(lines[0]).not.toContain('猫');
        expect(parsed()[0]?.['error']).toMatchObject({
            issues: [
                { path: 'counts.*', code: 'invalid_type' },
                { path: 'counts.*', code: 'invalid_type' }
            ]
        });
    });

    it('logs at most 10 issues and the count of all of them', () => {
        const { parsed, logger } = setup();
        const error = caught(() =>
            z.array(z.number()).parse(Array.from({ length: 50 }, () => 'x'))
        );

        logger.error('ipc', 'ipc.failed', {}, error);

        const logged = parsed()[0]?.['error'];
        expect(logged).toMatchObject({ issueCount: 50 });
        expect(JSON.stringify(logged).match(/invalid_type/g)).toHaveLength(10);
    });

    it('keeps only the stack frames, without the message line', () => {
        const { lines, logger } = setup();

        logger.error('x', 'x.failed', {}, new Error('line one\nline two'));

        expect(lines[0]).not.toContain('line one');
        expect(lines[0]).not.toContain('line two');
        expect(lines[0]).toContain('"frames":["at ');
    });

    it('drops a message line that looks like a frame', () => {
        const { lines, logger } = setup();

        logger.error(
            'x',
            'x.failed',
            {},
            new Error('parse failed\n    at line 3 of /Users/learner/MyShow.srt')
        );

        expect(lines[0]).not.toContain('MyShow');
        expect(lines[0]).toContain('"frames":["at ');
    });

    it('replaces the home folder in stack frames with ~', () => {
        const { lines, parsed, logger } = setup();
        const error = new TypeError('boom');
        error.stack = [
            'TypeError: boom',
            `    at load (${home}/Applications/Michigo.app/Contents/main.js:1:2)`,
            `    at file://${home}/Applications/Michigo.app/index.js:3:4`
        ].join('\n');

        logger.error('x', 'x.failed', {}, error);

        expect(lines[0]).not.toContain(home);
        expect(parsed()[0]?.['error']).toEqual({
            name: 'TypeError',
            frames: [
                'at load (~/Applications/Michigo.app/Contents/main.js:1:2)',
                'at file://~/Applications/Michigo.app/index.js:3:4'
            ]
        });
    });

    it('replaces a URL-encoded home folder in a renderer frame with ~', () => {
        const lines: string[] = [];
        const logger = createLogger({
            process: 'renderer',
            write: line => lines.push(line),
            dataDir,
            homeDir: '/Users/山田 太郎'
        });
        const error = new Error('boom');
        error.stack =
            'Error: boom\n    at file:///Users/%E5%B1%B1%E7%94%B0%20%E5%A4%AA%E9%83%8E/app.js:1:2';

        logger.error('app', 'uncaught.error', {}, error);

        expect(lines[0]).toContain('"frames":["at file://~/app.js:1:2"]');
    });

    it('hides a Windows home in both its backslash and its file URL form', () => {
        const lines: string[] = [];
        const logger = createLogger({
            process: 'renderer',
            write: line => lines.push(line),
            dataDir,
            homeDir: 'C:\\Users\\learner'
        });
        const error = new Error('boom');
        error.stack = [
            'Error: boom',
            '    at load (C:\\Users\\learner\\main.js:1:2)',
            '    at file:///C:/Users/learner/app.js:3:4'
        ].join('\n');

        logger.error('app', 'uncaught.error', {}, error);

        expect(JSON.parse(lines[0] ?? '')).toMatchObject({
            error: { frames: ['at load (~\\main.js:1:2)', 'at file:///~/app.js:3:4'] }
        });
    });

    it('leaves frames as they are when there is no home folder', () => {
        const lines: string[] = [];
        const logger = createLogger({
            process: 'main',
            write: line => lines.push(line),
            dataDir,
            homeDir: ''
        });
        const error = new Error('boom');
        error.stack = 'Error: boom\n    at load (/opt/michigo/main.js:1:2)';

        logger.error('app', 'uncaught.error', {}, error);

        expect(lines[0]).toContain('"frames":["at load (/opt/michigo/main.js:1:2)"]');
    });

    it('logs the message of a Michigo error, which is a code', () => {
        const { parsed, logger } = setup();

        logger.error('anki', 'anki.sync.failed', {}, new MichigoError('anki.closed'));

        expect(parsed()[0]?.['error']).toMatchObject({
            name: 'MichigoError',
            message: 'anki.closed'
        });
    });

    it('logs a thrown non-error by its type only', () => {
        const { lines, logger } = setup();

        logger.error('x', 'x.failed', {}, 'MyShow.srt');

        expect(lines[0]).not.toContain('MyShow');
        expect(JSON.parse(lines[0] ?? '')).toMatchObject({ error: { name: 'string' } });
    });

    it('leaves out a field whose value is undefined', () => {
        const { parsed, logger } = setup();

        logger.info('anki', 'anki.sync.done', { deck: undefined, count: 1 });

        expect(parsed()[0]).not.toHaveProperty('deck');
        expect(parsed()[0]).toMatchObject({ count: 1 });
    });

    it('logs a path inside the data folder relative to it', () => {
        const { parsed, logger } = setup();

        logger.info('storage', 'db.opened', { file: path.join(dataDir, 'michigo.db') });

        expect(parsed()[0]?.['file']).toBe('michigo.db');
    });

    it('treats a file URL as a path, and keeps a data-folder file whose name starts with ..', () => {
        const { lines, parsed, logger } = setup();

        logger.info('source', 'source.open', {
            inside: pathToFileURL(path.join(dataDir, 'michigo.db')).href,
            outside: pathToFileURL(show).href,
            dotted: path.join(dataDir, '..cache')
        });

        expect(lines[0]).not.toContain('MyShow');
        expect(parsed()[0]).not.toHaveProperty('outside');
        expect(parsed()[0]).toMatchObject({ inside: 'michigo.db', dotted: '..cache' });
    });

    it('logs an error passed at info', () => {
        const { parsed, logger } = setup();

        logger.info('app', 'app.retry', {}, new MichigoError('anki.closed'));

        expect(parsed()[0]?.['error']).toMatchObject({ message: 'anki.closed' });
    });

    it('never logs a path outside the data folder', () => {
        const { lines, parsed, logger } = setup();

        logger.info('source', 'source.import.start', {
            file: show,
            sibling: path.join(`${dataDir}-old`, 'michigo.db'),
            kind: 'srt'
        });

        expect(lines[0]).not.toContain('MyShow');
        expect(parsed()[0]).not.toHaveProperty('file');
        expect(parsed()[0]).not.toHaveProperty('sibling');
        expect(parsed()[0]?.['kind']).toBe('srt');
    });
});
