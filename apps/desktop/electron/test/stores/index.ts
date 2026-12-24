import type { Stores } from '@michigo/storage';

import { createTestProjectStore } from './projects';
import { createTestSettingsStore } from './settings';

/** Stores that keep their data in memory. */
export function createTestStores(): Stores {
    return { projects: createTestProjectStore(), settings: createTestSettingsStore() };
}
