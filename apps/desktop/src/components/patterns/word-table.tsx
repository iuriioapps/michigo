import { createColumnHelper, type ColumnVisibilityState } from '@tanstack/react-table';
import { Play } from 'lucide-react';
import { createContext, use, useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import {
    DataTable,
    type dataTableFeatures,
    type DataTableSelection,
    type DataTableSort
} from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Meta } from '@/components/ui/meta';
import { Switch } from '@/components/ui/switch';
import * as Tooltip from '@/components/ui/tooltip';
import { textLang } from '@/lib/lang';
import { cn } from '@/lib/utils';

export interface WordTableRow {
    id: string;
    /** The Spelling on display. */
    spelling: string;
    reading?: string;
    /** The gloss on display or the learner's translation. */
    meaning?: string;
    kind: 'word' | 'compound' | 'unrecognized';
    occurrences?: number;
    sources?: number;
    /** 5 for N5 to 1 for N1. */
    jlpt?: number;
    frequencyRank?: number;
    /** Names of the Word Lists that hold the word. */
    wordLists: readonly string[];
    known: boolean;
    /** False while every Audio Source is off; an Unrecognized row never plays. */
    canPlay: boolean;
}

export type WordTableView = 'project' | 'source' | 'wordBank' | 'wordList' | 'search';
/** `narrow` for a narrow window, `panel` while the side panel is open (Q36). */
export type WordTableColumnSet = 'full' | 'narrow' | 'panel';
export type WordTableEmpty = 'allKnown' | 'noneKnown' | 'emptyList' | 'noMatch';
type ColumnId = Exclude<keyof WordTableRow, 'id' | 'spelling' | 'canPlay'> | 'word';

// The fixed order of #52; a view leaves out what it does not need.
const order: readonly ColumnId[] = [
    'word',
    'reading',
    'meaning',
    'kind',
    'occurrences',
    'sources',
    'jlpt',
    'frequencyRank',
    'wordLists',
    'known'
];

// The Word Bank counts Sources instead of Occurrences (Q16); a Source has no Sources count.
const views: Record<WordTableView, readonly ColumnId[]> = {
    project: order,
    source: order.filter(id => id !== 'sources'),
    wordBank: order.filter(id => id !== 'kind' && id !== 'occurrences'),
    wordList: ['word', 'reading', 'meaning', 'kind', 'sources', 'wordLists', 'known'],
    search: ['word', 'reading', 'meaning', 'occurrences', 'jlpt', 'known']
};

// Each reduced set keeps the view's count column, Occurrences or else Sources.
const reduced: Record<Exclude<WordTableColumnSet, 'full'>, readonly ColumnId[]> = {
    narrow: ['word', 'reading', 'meaning', 'occurrences', 'jlpt', 'known'],
    panel: ['word', 'reading', 'occurrences', 'known']
};

function visibility(view: WordTableView, columnSet: WordTableColumnSet): ColumnVisibilityState {
    const shown = views[view];
    const count = shown.includes('occurrences') ? 'occurrences' : 'sources';
    const keep =
        columnSet === 'full'
            ? shown
            : reduced[columnSet].map(id => (id === 'occurrences' ? count : id));

    return Object.fromEntries(order.map(id => [id, shown.includes(id) && keep.includes(id)]));
}

const unrecognizedClasses =
    'underline decoration-(--color-fg-muted) decoration-dashed decoration-[1.5px] underline-offset-[7px]';

export interface WordTableProps {
    view: WordTableView;
    columnSet?: WordTableColumnSet;
    /** Rows matching the query, loaded or not; undefined while the first page loads. */
    rowCount: number | undefined;
    /** The row at an index of the current sort, or undefined while its page loads. */
    getRow: (index: number) => WordTableRow | undefined;
    onRangeChange?: (start: number, end: number) => void;
    sort?: DataTableSort;
    onSortChange?: (sort: DataTableSort) => void;
    /** With a selection, a checkbox column leads the table. */
    selection?: DataTableSelection;
    onSelectionChange?: (selection: DataTableSelection) => void;
    /** The Gap words line after the first `after` rows, and the Coverage target it reaches. */
    gap?: { after: number; target: number };
    /** The word open in the side panel. */
    openWordId?: string;
    onOpenWord: (id: string) => void;
    onPlay: (id: string) => void;
    onKnownChange: (id: string, known: boolean) => void;
    /** What shows when no row matches. */
    empty?: WordTableEmpty;
    onClearFilters?: () => void;
    onAddWord?: () => void;
    /** Read by a polite live region after each change, such as "1,061 words match". */
    summary?: string;
    /** Layout only; the scroll box needs a height. */
    className?: string;
}

type Actions = Pick<WordTableProps, 'onOpenWord' | 'onPlay' | 'onKnownChange'>;
// Cells read the callbacks here, so the columns stay one module-level list.
const ActionsContext = createContext<Actions | undefined>(undefined);

function useActions(): Actions {
    const actions = use(ActionsContext);
    if (actions === undefined) {
        throw new Error('A Word table cell renders outside the Word table');
    }
    return actions;
}

function ColumnName({ id }: { id: ColumnId }) {
    const { t } = useTranslation();
    return t(`patterns.wordTable.columns.${id}`);
}

function Count({ value, small = false }: { value: number | undefined; small?: boolean }) {
    const { t } = useTranslation();
    if (value === undefined) {
        return null;
    }
    const text = t('patterns.wordTable.number', { value });
    return small ? <span className="text-[13px]">{text}</span> : text;
}

function WordCell({ word }: { word: WordTableRow }) {
    const { t } = useTranslation();
    const { onOpenWord, onPlay } = useActions();
    const reasonId = useId();
    const label = t('patterns.wordTable.play', { word: word.spelling });
    const reason =
        word.kind === 'unrecognized'
            ? t('patterns.wordTable.noAudioUnrecognized')
            : word.canPlay
              ? undefined
              : t('patterns.wordTable.noAudio');

    return (
        <div className="flex items-center gap-1">
            {reason === undefined ? (
                <Button
                    variant="ghost"
                    icon={28}
                    aria-label={label}
                    onClick={() => onPlay(word.id)}
                >
                    <Play aria-hidden />
                </Button>
            ) : (
                <Tooltip.Root>
                    {/* aria-disabled keeps the button focusable, so its reason is reachable. */}
                    <Tooltip.Trigger
                        render={
                            <Button
                                variant="ghost"
                                icon={28}
                                aria-label={label}
                                aria-disabled
                                aria-describedby={reasonId}
                            />
                        }
                    >
                        <Play aria-hidden />
                    </Tooltip.Trigger>
                    <span id={reasonId} className="sr-only">
                        {reason}
                    </span>
                    <Tooltip.Popup>{reason}</Tooltip.Popup>
                </Tooltip.Root>
            )}
            <button
                type="button"
                lang="ja"
                className={cn(
                    'cursor-pointer truncate rounded-sm text-base text-heading hover:text-accent',
                    word.kind === 'unrecognized' ? unrecognizedClasses : ''
                )}
                onClick={() => onOpenWord(word.id)}
            >
                {word.spelling}
            </button>
        </div>
    );
}

function KindCell({ kind }: { kind: WordTableRow['kind'] }) {
    const { t } = useTranslation();
    return kind === 'word' ? null : (
        <span className="text-[13px] text-muted">{t(`patterns.wordTable.kind.${kind}`)}</span>
    );
}

function JlptCell({ level }: { level: number | undefined }) {
    const { t } = useTranslation();
    return level === undefined ? null : <Meta>{t('patterns.wordTable.level', { level })}</Meta>;
}

function WordListsCell({ lists }: { lists: readonly string[] }) {
    const { t } = useTranslation();
    // shortcut: one lang for the joined names, fine while names are all Japanese or all not.
    return lists.length === 0 ? null : (
        <span lang={textLang(lists.join(''))} className="text-[13px]">
            {t('patterns.wordTable.wordLists', { lists })}
        </span>
    );
}

function KnownCell({ word }: { word: WordTableRow }) {
    const { t } = useTranslation();
    const { onKnownChange } = useActions();
    // An Unrecognized piece counts as unknown until the learner acts in its Word detail.
    return word.kind === 'unrecognized' ? null : (
        <Switch
            aria-label={t('patterns.wordTable.knownSwitch', { word: word.spelling })}
            checked={word.known}
            onCheckedChange={known => onKnownChange(word.id, known)}
        />
    );
}

const helper = createColumnHelper<typeof dataTableFeatures, WordTableRow>();
const header = (id: ColumnId) => () => <ColumnName id={id} />;

const columns = helper.columns([
    helper.display({
        id: 'word',
        header: header('word'),
        size: 170,
        enableSorting: true,
        cell: ({ row }) => <WordCell word={row.original} />
    }),
    helper.accessor('reading', {
        header: header('reading'),
        size: 128,
        cell: ({ getValue }) => (
            <span lang="ja" className="text-[13px]">
                {getValue()}
            </span>
        )
    }),
    helper.accessor('meaning', {
        header: header('meaning'),
        cell: ({ getValue }) => <span className="text-[13px]">{getValue()}</span>
    }),
    helper.accessor('kind', {
        header: header('kind'),
        size: 96,
        cell: ({ getValue }) => <KindCell kind={getValue()} />
    }),
    helper.accessor('occurrences', {
        header: header('occurrences'),
        size: 110,
        enableSorting: true,
        sortDescFirst: true,
        meta: { numeric: true },
        cell: ({ getValue }) => <Count value={getValue()} />
    }),
    helper.accessor('sources', {
        header: header('sources'),
        size: 80,
        enableSorting: true,
        sortDescFirst: true,
        meta: { numeric: true },
        cell: ({ getValue }) => <Count value={getValue()} />
    }),
    helper.accessor('jlpt', {
        header: header('jlpt'),
        size: 56,
        enableSorting: true,
        cell: ({ getValue }) => <JlptCell level={getValue()} />
    }),
    helper.accessor('frequencyRank', {
        header: header('frequencyRank'),
        size: 90,
        enableSorting: true,
        meta: { numeric: true },
        cell: ({ getValue }) => <Count value={getValue()} small />
    }),
    helper.accessor('wordLists', {
        header: header('wordLists'),
        cell: ({ getValue }) => <WordListsCell lists={getValue()} />
    }),
    helper.display({
        id: 'known',
        header: header('known'),
        size: 64,
        enableSorting: true,
        cell: ({ row }) => <KnownCell word={row.original} />
    })
]);

/** The words of a Project, Source, Word Bank, Word List or Search, on the Data table. */
export function WordTable({
    view,
    columnSet = 'full',
    gap,
    openWordId,
    onOpenWord,
    onPlay,
    onKnownChange,
    empty,
    onClearFilters,
    onAddWord,
    ...props
}: WordTableProps) {
    const { t } = useTranslation();
    const actions = useMemo(
        () => ({ onOpenWord, onPlay, onKnownChange }),
        [onOpenWord, onPlay, onKnownChange]
    );
    const columnVisibility = useMemo(() => visibility(view, columnSet), [view, columnSet]);

    const emptyAction =
        empty === 'noMatch' && onClearFilters !== undefined ? (
            <Button size="sm" onClick={onClearFilters}>
                {t('patterns.wordTable.clearFilters')}
            </Button>
        ) : empty === 'emptyList' && onAddWord !== undefined ? (
            <Button size="sm" onClick={onAddWord}>
                {t('patterns.wordTable.addWord')}
            </Button>
        ) : undefined;

    return (
        <ActionsContext value={actions}>
            <DataTable
                label={t('patterns.wordTable.label')}
                columns={columns}
                getRowId={word => word.id}
                getRowName={word => word.spelling}
                columnVisibility={columnVisibility}
                openRowId={openWordId}
                gap={
                    gap === undefined
                        ? undefined
                        : {
                              after: gap.after,
                              label: t('patterns.wordTable.gap', { target: gap.target })
                          }
                }
                empty={
                    empty === undefined ? undefined : (
                        <EmptyState
                            size="compact"
                            heading={t(`patterns.wordTable.empty.${empty}`)}
                            description={t(`patterns.wordTable.empty.${empty}Hint`)}
                            action={emptyAction}
                        />
                    )
                }
                {...props}
            />
        </ActionsContext>
    );
}
