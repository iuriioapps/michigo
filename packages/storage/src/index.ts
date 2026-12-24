import type { ModuleInfo } from '@michigo/core/schemas';

export * from './client';
export type { StorageState } from './messages';
export * from './serve';
export type { Stores } from './stores';

/** Every store, with Snapshot and Backup. */
export const storageModule: ModuleInfo = {
    name: '@michigo/storage',
    version: '1.0.0',
    status: 'ready'
};
