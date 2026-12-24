import type { ModuleInfo } from '@michigo/core/schemas';

export * from './download';
export * from './load';

/** Fetch, check and install of the files the Manifest lists. */
export const manifestModule: ModuleInfo = {
    name: '@michigo/manifest',
    version: '1.0.0',
    status: 'ready'
};
