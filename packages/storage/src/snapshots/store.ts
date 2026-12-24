import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { type DatabaseSync, backup } from 'node:sqlite';

import type { SnapshotStore } from '@michigo/core';

/**
 * shortcut: every Snapshot stays, until the count to keep comes with the daily ones (#221).
 */
export function createSnapshotStore(db: DatabaseSync, now: () => number): SnapshotStore {
    let last: Promise<unknown> = Promise.resolve();

    return {
        async create(reason) {
            const file = db.location();

            // A database in memory has no folder, and nothing that a copy could save.
            if (file === null) {
                return;
            }
            // One after the other, because each one writes the same partial file.
            const next = last.then(() =>
                takeSnapshot(db, path.join(path.dirname(file), 'backups'), now(), reason)
            );
            last = next.catch(() => undefined);
            await next;
        }
    };
}

/** Copies the database into `dir`. A copy that fails halfway leaves no file that looks whole. */
export async function takeSnapshot(
    db: DatabaseSync,
    dir: string,
    at: number,
    reason?: string
): Promise<string> {
    // Windows allows no colon in a file name.
    const time = Temporal.Instant.fromEpochMilliseconds(at)
        .toString({ fractionalSecondDigits: 3 })
        .replaceAll(':', '-');
    const file = path.join(dir, `michigo-${time}${reason === undefined ? '' : `-${reason}`}.db`);
    // One fixed name, so the next Snapshot replaces what a killed process left.
    const partial = path.join(dir, 'snapshot.partial');

    await mkdir(dir, { recursive: true });
    try {
        await backup(db, partial);
        await rename(partial, file);

        return file;
    } catch (error) {
        await rm(partial, { force: true });
        throw error;
    }
}
