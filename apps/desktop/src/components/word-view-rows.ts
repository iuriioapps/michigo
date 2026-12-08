import type { FilterProperty, RankRange } from '@/components/patterns/filter-pills';
import type { KnownValue } from '@/components/patterns/word-view-bar';
import type { DataTableSelection, DataTableSort } from '@/components/ui/data-table';
import type { FakeWordRow } from '@/fake/words';

// shortcut: filters, search and sort run over fixture rows in memory, until a word view asks
// main for a window of rows, which SQLite sorts and filters.

export type ValueProperty = Exclude<FilterProperty, 'frequency'>;

/** One active filter: the checked values of a value pill, or the range of the Frequency pill. */
export type ActiveFilter =
    | { property: ValueProperty; values: string[] }
    | { property: 'frequency'; range: RankRange };

const readers: Record<ValueProperty, (row: FakeWordRow) => string[]> = {
    jlpt: row => [row.jlpt === undefined ? 'none' : String(row.jlpt)],
    kind: row => [row.kind],
    names: row => [row.name ? 'only' : 'without'],
    likelyName: row => [row.name && row.kind === 'unrecognized' ? 'yes' : 'no'],
    wordList: row => [...row.wordLists],
    partOfSpeech: row => [row.partOfSpeech]
};

/** The values a row has for a property; a row in several Word Lists has several. */
export function valuesOf(row: FakeWordRow, property: ValueProperty): string[] {
    return readers[property](row);
}

function inRange(rank: number | undefined, range: RankRange): boolean {
    if (rank === undefined) {
        return range.includeUnranked;
    }

    return (range.from === null || rank >= range.from) && (range.to === null || rank <= range.to);
}

/** Rows that every active filter and the search text let through. */
export function matching(
    rows: readonly FakeWordRow[],
    filters: readonly ActiveFilter[],
    search: string
): FakeWordRow[] {
    const text = search.trim().toLowerCase();

    return rows.filter(
        row =>
            filters.every(filter =>
                filter.property === 'frequency'
                    ? inRange(row.frequencyRank, filter.range)
                    : // A pill with nothing checked does not filter yet.
                      filter.values.length === 0 ||
                      valuesOf(row, filter.property).some(value => filter.values.includes(value))
            ) &&
            (text === '' ||
                [row.spelling, row.reading, row.meaning].some(field =>
                    field?.toLowerCase().includes(text)
                ))
    );
}

/** Rows of a Known value, given the ids of the Gap words. */
export function byKnown(
    rows: readonly FakeWordRow[],
    known: KnownValue,
    gapIds: ReadonlySet<string>
): FakeWordRow[] {
    const keep: Record<KnownValue, (row: FakeWordRow) => boolean> = {
        unknown: row => !row.known,
        gap: row => gapIds.has(row.id),
        known: row => row.known,
        all: () => true
    };

    return rows.filter(keep[known]);
}

/**
 * The Gap words: the unknown words by Occurrences, highest first, until Coverage reaches the
 * target. With fixture counts, a third of the unknown words stand in for that cut.
 */
export function gapWords(rows: readonly FakeWordRow[]): Set<string> {
    const unknown = rows
        .filter(row => !row.known)
        .toSorted((a, b) => (b.occurrences ?? 0) - (a.occurrences ?? 0));

    return new Set(unknown.slice(0, Math.ceil(unknown.length / 3)).map(row => row.id));
}

const collator = new Intl.Collator('ja');

function compare(a: FakeWordRow, b: FakeWordRow, id: string): number {
    switch (id) {
        case 'word': {
            return collator.compare(a.spelling, b.spelling);
        }
        case 'reading':
        case 'meaning': {
            return collator.compare(a[id] ?? '', b[id] ?? '');
        }
        case 'known': {
            return Number(a.known) - Number(b.known);
        }
        case 'occurrences':
        case 'sources':
        case 'jlpt':
        case 'frequencyRank': {
            return (a[id] ?? Number.MAX_SAFE_INTEGER) - (b[id] ?? Number.MAX_SAFE_INTEGER);
        }
        default: {
            return 0;
        }
    }
}

/** Rows in the order of a column, ties to the order they came in. */
export function sorted(rows: readonly FakeWordRow[], sort: DataTableSort): FakeWordRow[] {
    return rows.toSorted((a, b) => (sort.desc ? -1 : 1) * compare(a, b, sort.id));
}

/** How many rows a selection reaches among `total` matching rows. */
export function selectedCount(selection: DataTableSelection, total: number): number {
    return selection.kind === 'ids' ? selection.ids.size : total - selection.except.size;
}

/** The ids a selection reaches among the matching rows. */
export function selectedIds(
    selection: DataTableSelection,
    rows: readonly FakeWordRow[]
): Set<string> {
    return new Set(
        rows
            .map(row => row.id)
            .filter(id =>
                selection.kind === 'ids' ? selection.ids.has(id) : !selection.except.has(id)
            )
    );
}
