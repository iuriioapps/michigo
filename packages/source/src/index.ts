import type { ModuleInfo } from '@michigo/core/schemas';

export * from './batch';
export { readSourceFile } from './file';
export * from './projects';
export * from './sources';
export type { Line } from './text/line';
export * from './text/read';
export type { Sentence } from './text/sentences';

/** Projects, and the way from the file or the pasted text of a Source to its Lines and Sentences. */
export const sourceModule: ModuleInfo = {
    name: '@michigo/source',
    version: '1.0.0',
    status: 'ready'
};
