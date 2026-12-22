import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';

import { MichigoError } from '@michigo/core';

import { type Migration, migrations as allMigrations } from './migrations';

const SQLITE_BUSY = 5;

export interface OpenOptions {
    /** Holds `michigo.db` and `backups/`. Created when it is missing. */
    readonly dataDir: string;
    /** The clock, in epoch milliseconds. */
    readonly now: () => number;
    readonly migrations?: readonly Migration[];
    /** Called before the first migration of existing data, and after each one. */
    readonly onMigrating?: (progress: { done: number; total: number }) => void;
    /** How long to wait for another process to let go of the file. */
    readonly busyTimeoutMs?: number;
}

/**
 * Opens `michigo.db`, takes the lock on it and brings its schema up to date.
 *
 * Fails with `storage.inUse` when another process holds the file, and with `storage.newer` when a
 * newer Michigo saved it. That one keeps its schema and data; SQLite may only fold a WAL file that
 * a crash left behind into it.
 */
export async function openDatabase(options: OpenOptions): Promise<DatabaseSync> {
    const { dataDir, migrations = allMigrations, busyTimeoutMs = 1000 } = options;

    await mkdir(dataDir, { recursive: true });
    const db = new DatabaseSync(path.join(dataDir, 'michigo.db'), { timeout: busyTimeoutMs });

    try {
        // Before the first read: a file that enters WAL in this mode keeps its lock, so a
        // second process is refused instead of reading a schema that may change under it.
        db.exec('PRAGMA locking_mode = EXCLUSIVE');
        const version = userVersion(db);
        const latest = migrations.at(-1)?.version ?? 0;

        if (version > latest) {
            throw new MichigoError('storage.newer');
        }
        db.exec('PRAGMA journal_mode = WAL');
        // A read alone takes a shared lock; a write transaction takes the exclusive one.
        db.exec('BEGIN IMMEDIATE; COMMIT');
        await migrate(db, version, { ...options, migrations });

        return db;
    } catch (error) {
        db.close();
        throw isBusy(error) ? new MichigoError('storage.inUse', { cause: error }) : error;
    }
}

async function migrate(
    db: DatabaseSync,
    version: number,
    { dataDir, now, onMigrating, migrations }: OpenOptions & { migrations: readonly Migration[] }
): Promise<void> {
    const pending = migrations.filter(migration => migration.version > version);
    // A new file has nothing to lose and nothing to wait for.
    const existing = version > 0 && pending.length > 0;

    let snapshot: string | undefined;
    if (existing) {
        onMigrating?.({ done: 0, total: pending.length });
        snapshot = await takeSnapshot(db, path.join(dataDir, 'backups'), now());
    }
    for (const [index, migration] of pending.entries()) {
        db.exec('BEGIN IMMEDIATE');
        try {
            migration.up(db);
            db.exec(`PRAGMA user_version = ${String(migration.version)}`);
            db.exec('COMMIT');
        } catch (error) {
            // SQLite has rolled back by itself after some errors, such as a full disk.
            if (db.isTransaction) {
                db.exec('ROLLBACK');
            }
            // Nothing changed yet, so each retry would only add one more copy of the same data.
            if (index === 0 && snapshot !== undefined) {
                // The reason the migration failed matters more than a copy that stays.
                await rm(snapshot, { force: true }).catch(() => undefined);
            }
            throw error;
        }
        if (existing) {
            onMigrating?.({ done: index + 1, total: pending.length });
        }
    }
}

/** Copies the database into `dir`. A copy that fails halfway leaves no file that looks whole. */
async function takeSnapshot(db: DatabaseSync, dir: string, at: number): Promise<string> {
    // Windows allows no colon in a file name.
    const time = Temporal.Instant.fromEpochMilliseconds(at)
        .toString({ fractionalSecondDigits: 3 })
        .replaceAll(':', '-');
    const file = path.join(dir, `michigo-${time}.db`);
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

function userVersion(db: DatabaseSync): number {
    return Number(db.prepare('PRAGMA user_version').get()?.['user_version']);
}

function isBusy(error: unknown): boolean {
    // An extended code, such as SQLITE_BUSY_RECOVERY, holds the plain one in its low byte.
    return (
        error instanceof Error &&
        'errcode' in error &&
        typeof error.errcode === 'number' &&
        (error.errcode & 0xff) === SQLITE_BUSY
    );
}
