import { useState } from 'react';
import { fn } from 'storybook/test';

import type { DataTableSelection, DataTableSort } from '@/components/ui/data-table';

import preview from '../../../.storybook/preview';
import { WordTable, type WordTableProps, type WordTableRow } from './word-table';

const word = (row: Partial<WordTableRow> & Pick<WordTableRow, 'id' | 'spelling'>) => ({
    kind: 'word' as const,
    wordLists: [],
    known: false,
    canPlay: true,
    ...row
});

// The rows of the artboard, in "Occurrences, highest first".
const rows: WordTableRow[] = [
    word({
        id: 'mahou',
        spelling: '魔法',
        reading: 'まほう',
        meaning: 'magic',
        occurrences: 512,
        sources: 28,
        jlpt: 3,
        frequencyRank: 1204
    }),
    word({
        id: 'mahoutsukai',
        spelling: '魔法使い',
        reading: 'まほうつかい',
        meaning: 'magician',
        kind: 'compound',
        occurrences: 266,
        sources: 27,
        frequencyRank: 5410,
        wordLists: ['Magic-related words']
    }),
    word({
        id: 'neira',
        spelling: 'ネイラ',
        kind: 'unrecognized',
        occurrences: 39,
        sources: 9,
        canPlay: false
    }),
    word({
        id: 'yuusha',
        spelling: '勇者',
        reading: 'ゆうしゃ',
        meaning: 'hero',
        occurrences: 31,
        sources: 14,
        frequencyRank: 8022
    }),
    word({
        id: 'tsue',
        spelling: '杖',
        reading: 'つえ',
        meaning: 'staff; cane',
        occurrences: 24,
        sources: 11,
        jlpt: 1,
        frequencyRank: 9870,
        wordLists: ['Journey words']
    }),
    word({
        id: 'jumyou',
        spelling: '寿命',
        reading: 'じゅみょう',
        meaning: 'life span',
        occurrences: 18,
        sources: 9,
        jlpt: 1,
        frequencyRank: 6733,
        known: true
    })
];

type Fixture = Partial<WordTableProps> & {
    list?: readonly WordTableRow[];
    initialSelection?: DataTableSelection;
};

/** Holds the state a feature would own: sort, selection and the Known values. */
function Words({
    list = rows,
    initialSelection,
    sort: initialSort = { id: 'occurrences', desc: true },
    ...props
}: Fixture) {
    const [sort, setSort] = useState<DataTableSort>(initialSort);
    const [selection, setSelection] = useState(initialSelection);
    const [known, setKnown] = useState<Record<string, boolean>>({});
    const row = (index: number) => {
        const found = list[index];
        return found === undefined
            ? undefined
            : { ...found, known: known[found.id] ?? found.known };
    };

    return (
        <WordTable
            view="project"
            className="h-90"
            rowCount={list.length}
            getRow={row}
            sort={sort}
            onSortChange={setSort}
            selection={selection}
            onSelectionChange={setSelection}
            onOpenWord={fn()}
            onPlay={fn()}
            onKnownChange={(id, value) => setKnown(current => ({ ...current, [id]: value }))}
            {...props}
        />
    );
}

const meta = preview.meta({ component: WordTable });

/** view=project (ProjectWords): the Gap words line, an Unrecognized row, 2 selected. */
export const Project = meta.story({
    render: () => (
        <Words
            gap={{ after: 4, target: 95 }}
            initialSelection={{ kind: 'ids', ids: new Set(['mahou', 'mahoutsukai']) }}
        />
    )
});

/** The words of one Source (SourceTabs): no Sources column. */
export const Source = meta.story({
    render: () => <Words view="source" gap={{ after: 4, target: 95 }} />
});

/** view=wordBank: Sources instead of Occurrences (Q16), no Unrecognized, no Gap words line. */
export const WordBank = meta.story({
    render: () => (
        <Words
            view="wordBank"
            list={rows.filter(row => row.kind !== 'unrecognized')}
            sort={{ id: 'sources', desc: true }}
            initialSelection={{ kind: 'ids', ids: new Set() }}
        />
    )
});

/** view=wordList (WordLists): Kind and Sources, selection on. */
export const WordList = meta.story({
    render: () => (
        <Words
            view="wordList"
            sort={{ id: 'word', desc: false }}
            initialSelection={{ kind: 'ids', ids: new Set(['mahoutsukai']) }}
        />
    )
});

/** view=projectList (ProjectLists): Kind, and Occurrences in this Project. */
export const ProjectList = meta.story({
    render: () => <Words view="projectList" list={rows.slice(0, 4)} />
});

/** view=search: the Words section of the results page. */
export const Search = meta.story({ render: () => <Words view="search" list={rows.slice(0, 2)} /> });

/** The Search panel open keeps Word, Reading and Known (SearchPanel). */
export const SearchPanelOpen = meta.story({
    render: () => (
        <Words view="search" columnSet="panel" openWordId="mahou" list={rows.slice(0, 2)} />
    )
});

/** Every Audio Source is off: each Play button is disabled, with one shared tooltip. */
export const AudioOff = meta.story({
    render: () => <Words list={rows.map(row => ({ ...row, canPlay: false }))} />
});

/** The side panel is open: only Word, Reading, Occurrences and Known stay (Q36). */
export const PanelOpen = meta.story({
    render: () => <Words columnSet="panel" openWordId="tsue" gap={{ after: 4, target: 95 }} />
});

/** The Word Bank with the panel open keeps Sources as its count. */
export const WordBankPanelOpen = meta.story({
    render: () => <Words view="wordBank" columnSet="panel" openWordId="tsue" />
});

/** A narrow window keeps the columns of NarrowWords. */
export const Narrow = meta.story({
    render: () => <Words columnSet="narrow" gap={{ after: 4, target: 95 }} />
});

// Built when the story renders, not when the file loads for every other story.
const many = () =>
    Array.from({ length: 50_000 }, (_, index) => {
        const base = rows[index % rows.length]!;
        return { ...base, id: `${base.id}-${index}`, occurrences: 50_000 - index };
    });

/**
 * 50,000 words: only the rows in the scroll box are in the DOM. For scrolling by hand; the
 * windowing has its test in `data-table.test.tsx`.
 */
export const Scrolling = meta.story({
    tags: ['!test'],
    render: () => <Words list={many()} initialSelection={{ kind: 'all', except: new Set() }} />
});

/** The first page has not arrived. */
export const Loading = meta.story({ render: () => <Words rowCount={undefined} /> });

/** Unknown words of a Scope where every word is Known. */
export const AllKnown = meta.story({ render: () => <Words list={[]} empty="allKnown" /> });

export const WordBankAllKnown = meta.story({
    render: () => <Words view="wordBank" list={[]} empty="allKnown" />
});

/** Gap words when Coverage already reaches the target (#52). */
export const NoGapWords = meta.story({ render: () => <Words list={[]} empty="gapWords" /> });

/** Known words of a Scope with none Known yet. */
export const NoneKnown = meta.story({ render: () => <Words list={[]} empty="noneKnown" /> });

export const EmptyList = meta.story({
    render: () => <Words view="wordList" list={[]} empty="emptyList" onAddWord={fn()} />
});

export const NoMatch = meta.story({
    render: () => <Words list={[]} empty="noMatch" onClearFilters={fn()} />
});
