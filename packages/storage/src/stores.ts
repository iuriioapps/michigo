import type { DatabaseSync } from 'node:sqlite';

import type { ProjectStore } from '@michigo/source';

import { createProjectStore } from './projects/store';

/** Every store that `michigo.db` serves, under the name a call reaches it by. */
export interface Stores {
    readonly projects: ProjectStore;
}

export function createStores(db: DatabaseSync, now: () => number): Stores {
    return { projects: createProjectStore(db, now) };
}
