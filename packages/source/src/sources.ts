import type { Source } from '@michigo/core/schemas';

import type { ReadSource, SourceInput } from './text/read';

/** A Source that has been read and is not saved yet. */
export interface NewSource extends ReadSource {
    readonly projectId: string;
    readonly title: string;
    readonly input: SourceInput;
}

/** Keeps the Sources with their text. `@michigo/storage` implements it. */
export interface SourceStore {
    /** Saves the whole Source or nothing of it. */
    create(source: NewSource): Promise<Source>;
}
