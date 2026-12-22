import type { ModuleInfo } from '@michigo/core/schemas';

export * from './open';
export { createProjectStore } from './projects/store';

/** Every store, with Snapshot and Backup. */
export const storageModule: ModuleInfo = {
    name: '@michigo/storage',
    version: '1.0.0',
    status: 'ready'
};
