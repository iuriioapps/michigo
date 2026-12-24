import type { DatabaseSync } from 'node:sqlite';

/** Saves everything that `work` writes, or nothing when it fails. */
export function inTransaction<Result>(db: DatabaseSync, work: () => Result): Result {
    db.exec('BEGIN IMMEDIATE');
    try {
        const result = work();

        db.exec('COMMIT');

        return result;
    } catch (error) {
        // SQLite has rolled back by itself after some errors, such as a full disk.
        if (db.isTransaction) {
            db.exec('ROLLBACK');
        }
        throw error;
    }
}
