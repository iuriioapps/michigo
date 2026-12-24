import { DatabaseSync } from 'node:sqlite';

import { migrations } from '../migrations';
import { type Stores, createStores } from '../stores';

/**
 * The real stores on a new database in memory, for the tests of the app. Nobody has to close it: it
 * holds no file, and its memory goes with the stores.
 */
export function createTestStores(
    now: () => number = () => Temporal.Now.instant().epochMilliseconds
): Stores {
    const db = new DatabaseSync(':memory:');

    for (const migration of migrations) {
        migration.up(db);
    }

    return createStores(db, now);
}
