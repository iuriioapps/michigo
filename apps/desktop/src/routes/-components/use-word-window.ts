import {
    WORD_PAGE_MAX_ROWS,
    type WordPage,
    type WordQuery,
    type WordRow,
    kanaOf
} from '@michigo/core/schemas';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import type { WordTableRow } from '@/components/patterns/word-table';
import { orpc } from '@/lib/rpc';

const STEP = 50;

/** The id of a row. The text of a piece can look like the number of a word. */
const idOf = ({ wordId, text }: WordRow) => (wordId === undefined ? `:${text}` : String(wordId));

/** The word of a row, or undefined for an Unrecognized piece. */
export const idOfWord = (rowId: string): number | undefined =>
    rowId.startsWith(':') ? undefined : Number(rowId);

const rowOf = (row: WordRow): WordTableRow => ({
    id: idOf(row),
    spelling: row.text,
    reading:
        row.reading === undefined ? undefined : kanaOf({ text: row.text, reading: row.reading }),
    kind: row.wordId === undefined ? 'unrecognized' : 'word',
    occurrences: row.occurrences,
    sources: row.sources,
    wordLists: [],
    known: row.known,
    // shortcut: no word has audio, until an Audio Source can be on.
    canPlay: false
});

/** The words that the table draws, with where they stand in the list of their view. */
interface Shown {
    readonly page: WordPage;
    readonly rows: readonly WordTableRow[];
    readonly offset: number;
    readonly view: string;
}

/**
 * The rows of a word table. It reads the window that the table shows in one call, so the rows and the
 * total always belong together.
 */
export function useWordWindow(query: Omit<WordQuery, 'offset' | 'limit'>) {
    const [from, setFrom] = useState(0);
    // The rows on screen and some around them, in steps, so that a short scroll reads nothing.
    const offset = Math.max(0, Math.floor(from / STEP) - 1) * STEP;
    const read = useQuery(
        orpc.words.list.queryOptions({ input: { ...query, offset, limit: WORD_PAGE_MAX_ROWS } })
    );
    const view = JSON.stringify(query);
    const [shown, setShown] = useState<Shown>();

    // The old rows stay until the new ones are there, so a change shows no empty table.
    if (read.data !== undefined && (shown?.page !== read.data || shown.view !== view)) {
        setShown({ page: read.data, rows: read.data.rows.map(rowOf), offset, view });
    }

    return {
        read,
        /** False while the rows on screen are those of the view before. */
        isCurrent: shown?.view === view,
        total: shown?.page.total,
        unrecognized: shown?.page.unrecognized ?? 0,
        getRow: useCallback((index: number) => shown?.rows[index - shown.offset], [shown]),
        /** Where a row stands in the view, if it is one of the rows that are read. */
        indexOf: (id: string) => {
            const at = shown?.rows.findIndex(row => row.id === id) ?? -1;

            return shown === undefined || at < 0 ? undefined : shown.offset + at;
        },
        onRangeChange: setFrom
    };
}
