import type { DatabaseSync } from 'node:sqlite';

import { projects } from './001-projects';
import { settings } from './002-settings';
import { sources } from './003-sources';

/** One step of the schema. It runs in a transaction of its own, which also sets `user_version`. */
export interface Migration {
    readonly version: number;
    up(db: DatabaseSync): void;
}

/** In order, and never edited once released: a change to the schema is a new entry. */
export const migrations: readonly Migration[] = [projects, settings, sources];
