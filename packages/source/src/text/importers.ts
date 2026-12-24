import type { SourceFormat } from '@michigo/core/schemas';

import { ass } from './ass';
import type { Line } from './line';
import { lrc } from './lrc';
import { srt, webVtt } from './subtitles';

/** Reads one format. A new format is one more of these in `importers`. */
export interface Importer {
    /** Kept with the Source. */
    readonly id: SourceFormat;
    /** Of the file names, in lower case and with the dot. */
    readonly extensions: readonly string[];
    /** Whether a text whose name tells nothing, such as a pasted one, is in this format. */
    accepts(text: string): boolean;
    parse(text: string): Line[];
}

const plainText: Importer = {
    id: 'text',
    extensions: ['.txt'],
    accepts: () => true,
    parse: text => text.split('\n').map(paragraph => ({ text: paragraph }))
};

/** In the order they are asked. Plain text accepts everything, so it stays last. */
const importers: readonly Importer[] = [srt, webVtt, ass, lrc, plainText];

/** What the name of a file can end in, in lower case and with the dot. */
export const SOURCE_EXTENSIONS: ReadonlySet<string> = new Set(
    importers.flatMap(({ extensions }) => extensions)
);

/** The file name decides, and the text itself where the name tells nothing. */
export function findImporter(
    text: string,
    extension: string,
    ordered: readonly Importer[] = importers
): Importer {
    return (
        ordered.find(importer => importer.extensions.includes(extension)) ??
        ordered.find(importer => importer.accepts(text)) ??
        plainText
    );
}
