import type { DatabaseSync } from 'node:sqlite';

import { projects } from './001-projects';
import { settings } from './002-settings';
import { sources } from './003-sources';
import { words } from './004-words';
import { coverage } from './005-coverage';
import { groups } from './006-groups';
import { userWordChanges } from './007-user-word-changes';
import { wordLists } from './008-word-lists';

/** One step of the schema. It runs in a transaction of its own, which also sets `user_version`. */
export interface Migration {
    readonly version: number;
    up(db: DatabaseSync): void;
}

/** In order, and never edited once released: a change to the schema is a new entry. */
export const migrations: readonly Migration[] = [
    projects,
    settings,
    sources,
    words,
    coverage,
    groups,
    userWordChanges,
    wordLists
];
