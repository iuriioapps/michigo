import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { NewSource } from '@michigo/source';
import type { TestContext } from 'vitest';
import type { Migration } from '../migrations';

/** The `dataDir` fixture: a fresh data folder per test, removed after it. */
export async function dataDir({
    onTestFinished
}: Pick<TestContext, 'onTestFinished'>): Promise<string> {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-storage-'));
    // Runs after the hooks of the test, which close the database: Windows deletes no open file, and
    // the clean-up of a fixture would come before them.
    onTestFinished(() => rm(dir, { recursive: true, force: true }));

    return dir;
}

/** A small schema history, so the runner is tested apart from the real one. */
export const history: readonly Migration[] = [
    {
        version: 1,
        up(db) {
            db.exec("CREATE TABLE notes (body TEXT) STRICT; INSERT INTO notes VALUES ('kept')");
        }
    },
    {
        version: 2,
        up(db) {
            db.exec('ALTER TABLE notes ADD COLUMN stars INTEGER NOT NULL DEFAULT 3');
        }
    }
];

/** A Source with a timed Line of two Sentences and a Line without a time. */
export const market = (projectId: string): NewSource => ({
    projectId,
    title: '市場',
    input: { content: new Uint8Array([0xef, 0xbb, 0xbf, 0x31]), fileName: 'market.txt' },
    pipelineVersion: 4,
    format: 'text',
    lines: [
        {
            text: '朝だ。\n市場へ行く。',
            start: 1000,
            end: 2500,
            sentences: [
                { offset: 0, text: '朝だ。' },
                { offset: 4, text: '市場へ行く。' }
            ]
        },
        { text: '静かだ', sentences: [{ offset: 0, text: '静かだ' }] }
    ]
});
