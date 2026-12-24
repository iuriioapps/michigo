import type { DatabaseSync } from 'node:sqlite';

import type { Logger, SettingsStore, SnapshotStore } from '@michigo/core';
import type { GroupStore, ProjectStore, SourceStore } from '@michigo/source';
import type { CoverageStore, WordStore } from '@michigo/vocab';

import { createCoverageStore } from './counts/store';
import { createGroupStore } from './groups/store';
import { createProjectStore } from './projects/store';
import { createSettingsStore } from './settings/store';
import { createSnapshotStore } from './snapshots/store';
import { createSourceStore } from './sources/store';
import { createWordStore } from './words/store';

/** Every store that `michigo.db` serves, under the name a call reaches it by. */
export interface Stores {
    readonly coverage: CoverageStore;
    readonly groups: GroupStore;
    readonly projects: ProjectStore;
    readonly settings: SettingsStore;
    readonly snapshots: SnapshotStore;
    readonly sources: SourceStore;
    readonly words: WordStore;
}

export function createStores(db: DatabaseSync, now: () => number, log?: Logger): Stores {
    const coverage = createCoverageStore(db);

    return {
        coverage,
        groups: createGroupStore(db),
        projects: createProjectStore(db, now, log),
        settings: createSettingsStore(db),
        snapshots: createSnapshotStore(db, now),
        sources: createSourceStore(db, now),
        words: createWordStore(db, coverage, now, log)
    };
}
