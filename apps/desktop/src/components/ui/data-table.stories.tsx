import { createColumnHelper } from '@tanstack/react-table';
import { Play } from 'lucide-react';
import { useState } from 'react';

import { cn } from '@/lib/utils';

import preview from '../../../.storybook/preview';
import { Button } from './button';
import {
    DataTable,
    dataTableCellClasses,
    type dataTableFeatures,
    type DataTableProps,
    type DataTableSelection,
    type DataTableSort
} from './data-table';
import { EmptyState } from './empty-state';
import { TextLink } from './link';
import { Switch } from './switch';
import { numericClasses } from './table';

const meta = preview.meta({ component: DataTable });

interface Word {
    id: string;
    word: string;
    reading: string;
    meaning: string;
    occurrences: number;
    sources: number;
}

const samples = [
    ['魔法', 'まほう', 'magic'],
    ['寿命', 'じゅみょう', 'life span'],
    ['杖', 'つえ', 'staff; cane'],
    ['勇者', 'ゆうしゃ', 'hero'],
    ['旅', 'たび', 'journey'],
    ['魔族', 'まぞく', 'demon race'],
    ['花畑', 'はなばたけ', 'flower field'],
    ['弟子', 'でし', 'apprentice']
] as const;

const loaded: Word[] = [];

/**
 * A row of a fixture list, by its index in the "Occurrences, highest first" sort. The same
 * object each time, as rows from the query cache are.
 */
function fixtureWord(index: number): Word {
    const [word, reading, meaning] = samples[index % samples.length]!;

    return (loaded[index] ??= {
        id: `w${index}`,
        word,
        reading,
        meaning,
        occurrences: 50_000 - index,
        sources: (index % 28) + 1
    });
}

const helper = createColumnHelper<typeof dataTableFeatures, Word>();

const wordColumns = helper.columns([
    helper.accessor('word', {
        header: 'Word',
        size: 140,
        cell: ({ row }) => (
            <div className="flex items-center gap-1">
                <Button variant="ghost" icon={28} aria-label={`Play ${row.original.word}`}>
                    <Play aria-hidden />
                </Button>
                <span lang="ja" className="text-base/6 text-heading">
                    {row.original.word}
                </span>
            </div>
        )
    }),
    helper.accessor('reading', {
        header: 'Reading',
        size: 100,
        cell: ({ getValue }) => (
            <span lang="ja" className="text-sm">
                {getValue()}
            </span>
        )
    }),
    helper.accessor('meaning', {
        header: 'Meaning',
        cell: ({ getValue }) => <span className="text-sm">{getValue()}</span>
    }),
    helper.accessor('occurrences', {
        header: 'Occurrences',
        size: 104,
        enableSorting: true,
        sortDescFirst: true,
        meta: { numeric: true },
        cell: ({ getValue }) => getValue().toLocaleString('en')
    }),
    helper.accessor('sources', {
        header: 'Sources',
        size: 80,
        // A header that does not sort shows its hint on the header text.
        meta: { numeric: true, hint: 'Counts update when a Source is next loaded' }
    }),
    helper.display({
        id: 'known',
        header: 'Known',
        size: 72,
        cell: ({ row }) => <Switch aria-label={`${row.original.word} known`} />
    })
]);

type WordsProps = Partial<DataTableProps<Word>> & { initialSelection?: DataTableSelection };

/** A list of 50,000 words whose fixture "sort" reverses the order. */
function Words({ initialSelection, ...overrides }: WordsProps) {
    // Spread, not a default, so the Loading story can pass an undefined count.
    const { rowCount, ...props } = { rowCount: 50_000 as number | undefined, ...overrides };
    const [sort, setSort] = useState<DataTableSort>({ id: 'occurrences', desc: true });
    const [selection, setSelection] = useState<DataTableSelection>(
        initialSelection ?? { kind: 'ids', ids: new Set() }
    );

    return (
        <DataTable
            label="Words"
            className="h-96"
            columns={wordColumns}
            rowCount={rowCount}
            getRow={index => fixtureWord(sort.desc ? index : (rowCount ?? 0) - 1 - index)}
            getRowId={word => word.id}
            getRowName={word => word.word}
            sort={sort}
            onSortChange={setSort}
            selection={selection}
            onSelectionChange={setSelection}
            summary={
                rowCount === undefined ? undefined : `${rowCount.toLocaleString('en')} words match`
            }
            {...props}
        />
    );
}

// 50,000 rows; only the rows in the scroll box and the overscan are in the DOM.
export const Default = meta.story({ render: () => <Words /> });

// The first page has not arrived yet.
export const Loading = meta.story({ render: () => <Words rowCount={undefined} /> });

export const Empty = meta.story({
    render: () => (
        <Words
            rowCount={0}
            summary="No words yet"
            empty={
                <EmptyState
                    size="compact"
                    heading="No words yet"
                    description="Add a Source to this Project to see its words."
                    action={<Button size="sm">Add Source</Button>}
                />
            }
        />
    )
});

// Some rows picked by id; the header checkbox shows the mixed state.
export const SelectionSome = meta.story({
    render: () => <Words initialSelection={{ kind: 'ids', ids: new Set(['w0', 'w3']) }} />
});

// "Select all 50,000" except one row, which includes rows that never loaded.
export const SelectionAllMatching = meta.story({
    render: () => <Words initialSelection={{ kind: 'all', except: new Set(['w1']) }} />
});

// The Gap words line after the last Gap word, an item of the virtual list.
export const GapWords = meta.story({
    render: () => (
        <Words
            gap={{
                after: 4,
                label: 'Gap words end here: 4 above the line reach the 95% target',
                target: 95
            }}
        />
    )
});

// With no target, the line names the last Gap word only.
export const GapWordsNoTarget = meta.story({
    render: () => <Words gap={{ after: 4, label: 'Gap words end here' }} />
});

// "Select all 50,000" with no exception: the header checkbox is checked.
export const SelectionAll = meta.story({
    render: () => <Words initialSelection={{ kind: 'all', except: new Set() }} />
});

// Sorted ascending: the header shows the up arrow.
export const SortAscending = meta.story({
    render: () => <Words sort={{ id: 'occurrences', desc: false }} />
});

// Rows 3 to 9 have not arrived; each shows a placeholder of the same height.
export const PlaceholderRows = meta.story({
    render: () => (
        <Words getRow={index => (index >= 3 && index < 10 ? undefined : fixtureWord(index))} />
    )
});

// With the side panel open, only the key columns stay, and the open row is marked.
export const PanelOpen = meta.story({
    render: () => (
        <Words
            columnVisibility={{ meaning: false, sources: false }}
            openRowId="w1"
            initialSelection={{ kind: 'ids', ids: new Set(['w0']) }}
        />
    )
});

interface Source {
    id: string;
    title: string;
    words: number;
    group: boolean;
}

const sourceHelper = createColumnHelper<typeof dataTableFeatures, Source>();
const sourceColumns = sourceHelper.columns([
    sourceHelper.accessor('title', {
        header: 'Title',
        cell: ({ row, getValue }) => (
            <TextLink href={`#${row.original.id}`} lang="ja">
                {getValue()}
            </TextLink>
        )
    }),
    sourceHelper.accessor('words', { header: 'Words', size: 96, meta: { numeric: true } })
]);

const sources: Source[] = ['Season 1', 'Season 2', 'Lyrics'].flatMap((group, g) => [
    { id: `g${g}`, title: group, words: 3120 - g * 400, group: true },
    ...[1, 2, 3].map(n => ({
        id: `s${g}-${n}`,
        title: `S0${g + 1}E0${n} 長い旅のあと`,
        words: 640 - n * 10,
        group: false
    }))
]);

// Group rows are items of the list too, with cells of their own.
export const GroupRows = meta.story({
    render: () => (
        <DataTable
            label="Sources"
            className="h-96"
            columns={sourceColumns}
            rowCount={sources.length}
            getRow={index => sources[index]}
            getRowId={source => source.id}
            getRowName={source => source.title}
            renderGroup={source =>
                source.group ? (
                    <>
                        <td className={dataTableCellClasses}>{source.title}</td>
                        <td className={cn(dataTableCellClasses, numericClasses)}>
                            {source.words.toLocaleString('en')}
                        </td>
                    </>
                ) : undefined
            }
        />
    )
});
