import type { DatabaseSync } from 'node:sqlite';

import { schema } from './001-schema';

/** One step of the schema. It runs in a transaction of its own, which also sets `user_version`. */
export interface Migration {
    readonly version: number;
    up(db: DatabaseSync): void;
}

/**
 * In order, and never edited once released: a change to the schema is a new entry. Nothing is released
 * yet, so v1 has one.
 */
export const migrations: readonly Migration[] = [schema];
