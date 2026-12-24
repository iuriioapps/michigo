import type { DatabaseSync } from 'node:sqlite';

import type { SettingsStore } from '@michigo/core';
import type { ProjectStore, SourceStore } from '@michigo/source';

import { createProjectStore } from './projects/store';
import { createSettingsStore } from './settings/store';
import { createSourceStore } from './sources/store';

/** Every store that `michigo.db` serves, under the name a call reaches it by. */
export interface Stores {
    readonly projects: ProjectStore;
    readonly settings: SettingsStore;
    readonly sources: SourceStore;
}

export function createStores(db: DatabaseSync, now: () => number): Stores {
    return {
        projects: createProjectStore(db, now),
        settings: createSettingsStore(db),
        sources: createSourceStore(db, now)
    };
}
