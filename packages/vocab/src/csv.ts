import { kanaOf } from '@michigo/core/schemas';

/** One word of an export. */
export interface ExportedWord {
    readonly text: string;
    readonly reading: string;
    readonly known: boolean;
    readonly translation: string;
    readonly note: string;
    /** As the tokenizer gives them. */
    readonly partOfSpeech: string;
    /** In the Scope of the view. The Word Bank has none. */
    readonly occurrences?: number;
}

/**
 * The columns of an export, in their order. The import finds the first six by these names, so they are
 * the same in each language of the app.
 * shortcut: the empty ones wait for the Word Lists and the Reference data.
 */
const COLUMNS: Record<string, (word: ExportedWord) => string> = {
    'Word': ({ text }) => text,
    'Reading': kanaOf,
    'Known': ({ known }) => (known ? 'Yes' : 'No'),
    'Translation': ({ translation }) => translation,
    'Note': ({ note }) => note,
    'Word Lists': () => '',
    'Part of speech': ({ partOfSpeech }) => partOfSpeech,
    'JLPT level': () => '',
    'Frequency rank': () => '',
    'Occurrences': ({ occurrences = '' }) => String(occurrences)
};

// The import takes a line that starts with # as a comment.
const lineOf = (fields: readonly string[]) =>
    `${fields.map(field => (/^#|[",\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field)).join(',')}\r\n`;

/** The text of a CSV file with a header row. It starts with a BOM, so a spreadsheet reads it as UTF-8. */
export function csvOf(words: readonly ExportedWord[], hasOccurrences = true): string {
    const names = Object.keys(COLUMNS).filter(name => hasOccurrences || name !== 'Occurrences');

    return [
        `\uFEFF${lineOf(names)}`,
        ...words.map(word => lineOf(names.map(name => COLUMNS[name]?.(word) ?? '')))
    ].join('');
}
