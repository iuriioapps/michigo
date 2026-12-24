import type { Source } from '@michigo/core/schemas';

/** The name of the format of a stored Source, under `sources.format` in the catalog. */
export const formatKey = ({ format, fileName }: Pick<Source, 'format' | 'fileName'>) =>
    format === 'text' ? (fileName === undefined ? 'pasted' : 'txt') : format;
