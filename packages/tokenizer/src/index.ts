import type { ModuleInfo } from '@michigo/core/schemas';

export { TOKENIZER_BUILD, type PublishedBuild, type TokenizerArchive } from './build';
export * from './client';
export { type InstallOptions, installDictionary, removeLeftovers } from './install';
export type { LexemePiece, Piece, ReadText, UnrecognizedPiece, UserWordPiece } from './pieces';

/**
 * Japanese tokenization with the native Lindera binding.
 * This entry is for main and loads no native code. The utility process imports `serveTokenizer`
 * from `@michigo/tokenizer/serve`, which loads the binding.
 */
export const tokenizerModule: ModuleInfo = {
    name: '@michigo/tokenizer',
    version: '1.0.0',
    status: 'ready'
};
