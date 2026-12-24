import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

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
