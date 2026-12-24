import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { createLogFile, createLogger } from '@michigo/log';
import { describe, expect, it as base } from 'vitest';

import { formatDiagnostics } from './diagnostics';

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dir', async ({}, { onCleanup }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-diagnostics-'));
    onCleanup(() => rm(dir, { recursive: true, force: true }));

    return dir;
});

describe('formatDiagnostics', () => {
    it('holds the versions and the log lines, and nothing of the learner', async ({ dir }) => {
        const homeDir = '/home/hanako';
        const file = createLogFile(dir);
        const log = createLogger({
            process: 'main',
            write: line => {
                file.write(line);
            },
            dataDir: `${homeDir}/michigo`,
            homeDir
        });
        const failure = Object.assign(new Error(`ENOENT, open '${homeDir}/星降る森.srt'`), {
            code: 'ENOENT',
            stack: `Error: ENOENT, open '${homeDir}/星降る森.srt'\n    at read (${homeDir}/app/main.js:1:2)`
        });
        log.info('ipc', 'ipc.start', { actionId: 'a1', file: `${homeDir}/Desktop/星降る森.srt` });
        log.error('source', 'source.import.failed', { bytes: 12 }, failure);
        log.error('process', 'unhandled.rejection', {}, '魔法使いは村に着いた');

        const text = formatDiagnostics({
            version: '1.0.0',
            system: 'darwin-x64 25.6.0',
            electron: '45.7.0',
            tokenizerBuild: undefined,
            log: { lines: await file.tail(200) }
        });

        expect(text).toContain(
            'Michigo: 1.0.0\nSystem: darwin-x64 25.6.0\nElectron: 45.7.0\nTokenizer dictionary: not installed\n'
        );
        expect(text.match(/"event"/gu)).toHaveLength(3);
        expect(text).toContain('ENOENT');
        for (const secret of ['星降る森', '魔法使い', 'hanako', 'Desktop']) {
            expect(text).not.toContain(secret);
        }
    });

    it('drops the oldest lines that would not fit into a GitHub issue', () => {
        const lines = Array.from({ length: 200 }, (_, index) =>
            `${String(index)} `.padEnd(500, 'x')
        );

        const text = formatDiagnostics({
            version: '1.0.0',
            system: 'linux-x64',
            electron: '45.7.0',
            tokenizerBuild: undefined,
            log: { lines }
        });

        expect(text.length).toBeLessThan(56_000);
        expect(text).toContain('\n199 x');
        expect(text).not.toContain('\n0 x');
    });
});
