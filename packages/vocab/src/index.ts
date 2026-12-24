import type { ModuleInfo } from '@michigo/core/schemas';

export * from './coverage';
export * from './csv';
export * from './words';

/** The Word Bank and Known. */
export const vocabModule: ModuleInfo = {
    name: '@michigo/vocab',
    version: '1.0.0',
    status: 'ready'
};
export { partOfSpeechOf } from './part-of-speech';
