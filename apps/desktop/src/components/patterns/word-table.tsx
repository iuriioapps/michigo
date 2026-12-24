import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import { createColumnHelper, type ColumnVisibilityState } from '@tanstack/react-table';
import { Play } from 'lucide-react';
import { createContext, use, useId, useMemo } from 'react';
import type { TFunction } from 'i18next';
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
    /** In the Scope; in a `projectList`, in the Project. */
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

/** `projectList` is a Word List inside a Project. */
export type WordTableView =
    | 'project'
    | 'source'
    | 'projectList'
    | 'wordBank'
    | 'wordList'
    | 'search';
/** `narrow` for a narrow window, `panel` while the side panel is open (Q36). */
export type WordTableColumnSet = 'full' | 'narrow' | 'panel';
export type WordTableEmpty =
    | 'noWords'
    | 'allKnown'
    | 'noneKnown'
    | 'gapWords'
    | 'emptyList'
    | 'noMatch';
type ColumnId = Exclude<keyof WordTableRow, 'id' | 'spelling' | 'canPlay'> | 'word';
type HintId = 'occurrences' | 'sources' | 'jlpt';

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

// Where PatWordTable and a screen artboard differ, the screen wins: the owner drew it last.
const views: Record<WordTableView, readonly ColumnId[]> = {
    // ProjectWords: no Kind and no Word Lists.
    project: order.filter(id => id !== 'kind' && id !== 'wordLists'),
    // SourceTabs: the Project's columns without Sources.
    source: order.filter(id => id !== 'kind' && id !== 'wordLists' && id !== 'sources'),
    // ProjectLists: Kind, and Occurrences in this Project.
    projectList: ['word', 'reading', 'meaning', 'kind', 'occurrences', 'known'],
    // WordBank: Sources instead of Occurrences (Q16), no Kind.
    wordBank: order.filter(id => id !== 'kind' && id !== 'occurrences'),
    // WordLists: no Word Lists column.
    wordList: ['word', 'reading', 'meaning', 'kind', 'sources', 'known'],
    // Search: JLPT and no Occurrences.
    search: ['word', 'reading', 'meaning', 'jlpt', 'known']
};

// The header tooltips of the screen artboards.
const hints: Record<WordTableView, readonly HintId[]> = {
    project: ['jlpt'],
    source: ['jlpt'],
    projectList: ['occurrences'],
    wordBank: ['sources', 'jlpt'],
    wordList: ['sources'],
    search: ['jlpt']
};

// Each reduced set keeps the view's count column, Occurrences or else Sources, if it has one,
// so the Search panel keeps Word, Reading and Known (Q14, SearchPanel).
const reduced: Record<Exclude<WordTableColumnSet, 'full'>, readonly ColumnId[]> = {
    narrow: ['word', 'reading', 'meaning', 'occurrences', 'jlpt', 'known'],
    panel: ['word', 'reading', 'occurrences', 'known']
};

// They come from a Dictionary or another part of the Reference data.
const reference: readonly ColumnId[] = ['meaning', 'jlpt', 'frequencyRank'];

function visibility(
    view: WordTableView,
    columnSet: WordTableColumnSet,
    hasReference: boolean
): ColumnVisibilityState {
    const shown = views[view];
    const count = shown.includes('occurrences') ? 'occurrences' : 'sources';
    const keep =
        columnSet === 'full'
            ? shown
            : reduced[columnSet].map(id => (id === 'occurrences' ? count : id));

    return Object.fromEntries(
        order.map(id => [
            id,
            shown.includes(id) && keep.includes(id) && (hasReference || !reference.includes(id))
        ])
    );
}

const unrecognizedClasses =
    'underline decoration-(--color-fg-muted) decoration-dashed decoration-[1.5px] underline-offset-7';

export interface WordTableProps {
    view: WordTableView;
    columnSet?: WordTableColumnSet;
    /** Without Reference data, its columns would be empty. */
    hasReference?: boolean;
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
    /** The row to scroll into view. Each new object scrolls again. */
    reveal?: { readonly index: number };
    /** Without it, a word is only text. */
    onOpenWord?: (id: string) => void;
    onPlay?: (id: string) => void;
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

// Why a Play button is disabled; the Word detail says "Audio off" in the same words.
const reasons = {
    unrecognized: 'patterns.wordTable.noAudioUnrecognized',
    audioOff: 'patterns.wordDetail.audioOff'
} as const;
type Reason = keyof typeof reasons;

interface CellContext extends Pick<WordTableProps, 'onOpenWord' | 'onPlay' | 'onKnownChange'> {
    t: TFunction;
    listFormat: Intl.ListFormat;
    /** One Tooltip serves every disabled Play button. */
    playTooltip: BaseTooltip.Handle<Reason>;
    /** The ids of the hidden reasons that describe a disabled Play button. */
    reasonIds: Record<Reason, string>;
}

// Cells read the callbacks and one `t` here, so the columns stay a fixed list per view.
const CellContext = createContext<CellContext | undefined>(undefined);

function useCell(): CellContext {
    const context = use(CellContext);
    if (context === undefined) {
        throw new Error('A Word table cell renders outside the Word table');
    }
    return context;
}

function ColumnName({ id }: { id: ColumnId }) {
    return useCell().t(`patterns.wordTable.columns.${id}`);
}

function ColumnHint({ id }: { id: HintId }) {
    return useCell().t(`patterns.wordTable.hints.${id}`);
}

function Count({ value, small = false }: { value: number | undefined; small?: boolean }) {
    const { t } = useCell();
    if (value === undefined) {
        return null;
    }
    const text = t('patterns.wordTable.number', { value });
    return small ? <span className="text-sm">{text}</span> : text;
}

function WordCell({ word }: { word: WordTableRow }) {
    const { t, onOpenWord, onPlay, playTooltip, reasonIds } = useCell();
    const label = t('patterns.wordTable.play', { word: word.spelling });
    const reason: Reason | undefined =
        word.kind === 'unrecognized' ? 'unrecognized' : word.canPlay ? undefined : 'audioOff';
    const text = cn(
        'truncate text-base/6 text-heading',
        word.kind === 'unrecognized' ? unrecognizedClasses : ''
    );

    return (
        <div className="flex items-center gap-1">
            {reason === undefined ? (
                <Button
                    variant="ghost"
                    icon={28}
                    aria-label={label}
                    onClick={() => onPlay?.(word.id)}
                >
                    <Play aria-hidden />
                </Button>
            ) : (
                // aria-disabled keeps the button focusable, so its reason is reachable.
                <Tooltip.Trigger
                    handle={playTooltip}
                    payload={reason}
                    render={
                        <Button
                            variant="ghost"
                            icon={28}
                            aria-label={label}
                            aria-disabled
                            aria-describedby={reasonIds[reason]}
                        />
                    }
                >
                    <Play aria-hidden />
                </Tooltip.Trigger>
            )}
            {onOpenWord === undefined ? (
                <span lang="ja" className={text}>
                    {word.spelling}
                </span>
            ) : (
                <button
                    type="button"
                    lang="ja"
                    className={cn(text, 'cursor-pointer rounded-sm hover:text-accent')}
                    onClick={() => onOpenWord(word.id)}
                >
                    {word.spelling}
                </button>
            )}
        </div>
    );
}

function KindCell({ kind }: { kind: WordTableRow['kind'] }) {
    const { t } = useCell();
    return kind === 'word' ? null : (
        <span className="text-sm text-muted">{t(`patterns.wordTable.kind.${kind}`)}</span>
    );
}

function JlptCell({ level }: { level: number | undefined }) {
    const { t } = useCell();
    return level === undefined ? null : <Meta>{t('patterns.wordTable.level', { level })}</Meta>;
}

function WordListsCell({ lists }: { lists: readonly string[] }) {
    const { listFormat } = useCell();
    // Each name gets its own lang, as a learner may name one list in Japanese and the next not.
    return lists.length === 0 ? null : (
        <span className="text-sm">
            {listFormat.formatToParts(lists).map((part, index) =>
                part.type === 'element' ? (
                    // oxlint-disable-next-line react/no-array-index-key -- the parts of one fixed list; two lists may share a name
                    <span key={index} lang={textLang(part.value)}>
                        {part.value}
                    </span>
                ) : (
                    part.value
                )
            )}
        </span>
    );
}

function KnownCell({ word }: { word: WordTableRow }) {
    const { t, onKnownChange } = useCell();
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

function makeColumns(view: WordTableView) {
    const hint = (id: HintId) => (hints[view].includes(id) ? <ColumnHint id={id} /> : undefined);

    return helper.columns([
        // The storage worker sorts Word by reading (#52); the accessor only makes it sortable.
        helper.accessor('spelling', {
            id: 'word',
            header: header('word'),
            size: 170,
            enableSorting: true,
            sortDescFirst: false,
            cell: ({ row }) => <WordCell word={row.original} />
        }),
        // No size: Reading takes the free width.
        helper.accessor('reading', {
            header: header('reading'),
            cell: ({ getValue }) => (
                <span lang="ja" className="text-sm">
                    {getValue()}
                </span>
            )
        }),
        helper.accessor('meaning', {
            header: header('meaning'),
            cell: ({ getValue }) => <span className="text-sm">{getValue()}</span>
        }),
        helper.accessor('kind', {
            header: header('kind'),
            // Room for "Unrecognized" beside the cell padding.
            size: 128,
            cell: ({ getValue }) => <KindCell kind={getValue()} />
        }),
        helper.accessor('occurrences', {
            header: header('occurrences'),
            size: 110,
            enableSorting: true,
            sortDescFirst: true,
            meta: { numeric: true, hint: hint('occurrences') },
            cell: ({ getValue }) => <Count value={getValue()} />
        }),
        helper.accessor('sources', {
            header: header('sources'),
            size: 80,
            enableSorting: true,
            sortDescFirst: true,
            meta: { numeric: true, hint: hint('sources') },
            cell: ({ getValue }) => <Count value={getValue()} />
        }),
        helper.accessor('jlpt', {
            header: header('jlpt'),
            size: 56,
            enableSorting: true,
            meta: { hint: hint('jlpt') },
            cell: ({ getValue }) => <JlptCell level={getValue()} />
        }),
        // Lowest first on the first click (#52).
        helper.accessor('frequencyRank', {
            header: header('frequencyRank'),
            size: 90,
            enableSorting: true,
            sortDescFirst: false,
            meta: { numeric: true },
            cell: ({ getValue }) => <Count value={getValue()} small />
        }),
        helper.accessor('wordLists', {
            header: header('wordLists'),
            cell: ({ getValue }) => <WordListsCell lists={getValue()} />
        }),
        helper.accessor('known', {
            header: header('known'),
            size: 64,
            enableSorting: true,
            cell: ({ row }) => <KnownCell word={row.original} />
        })
    ]);
}

// The Known control shows only in a Project's views and the Word Bank.
const projectViews: readonly WordTableView[] = ['project', 'source', 'projectList'];

/** The words of a Project, Source, Word Bank, Word List or Search, on the Data table. */
export function WordTable({
    view,
    columnSet = 'full',
    hasReference = true,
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
    const { t, i18n } = useTranslation();
    const reasonId = useId();
    const playTooltip = useMemo(() => BaseTooltip.createHandle<Reason>(), []);
    const cell = useMemo<CellContext>(
        () => ({
            t,
            listFormat: new Intl.ListFormat(i18n.resolvedLanguage),
            onOpenWord,
            onPlay,
            onKnownChange,
            playTooltip,
            reasonIds: { unrecognized: `${reasonId}-unrecognized`, audioOff: `${reasonId}-off` }
        }),
        [t, i18n.resolvedLanguage, onOpenWord, onPlay, onKnownChange, playTooltip, reasonId]
    );
    const columns = useMemo(() => makeColumns(view), [view]);
    const columnVisibility = useMemo(
        () => visibility(view, columnSet, hasReference),
        [view, columnSet, hasReference]
    );

    const emptyAction =
        empty === 'noMatch' && onClearFilters !== undefined ? (
            <Button size="sm" onClick={onClearFilters}>
                {t('patterns.wordTable.clearFilters')}
            </Button>
        ) : (empty === 'emptyList' || (empty === 'noWords' && view === 'wordBank')) &&
          onAddWord !== undefined ? (
            <Button size="sm" onClick={onAddWord}>
                {t('patterns.wordTable.addWord')}
            </Button>
        ) : undefined;
    const emptyHint =
        empty === undefined || empty === 'gapWords'
            ? undefined
            : !projectViews.includes(view) &&
                (empty === 'allKnown' || empty === 'noneKnown' || empty === 'noWords')
              ? t(`patterns.wordTable.empty.${empty}WordBankHint`)
              : t(`patterns.wordTable.empty.${empty}Hint`);

    return (
        <CellContext value={cell}>
            <DataTable
                label={t('patterns.wordTable.label')}
                // Reading and Meaning take the free width; below this the table scrolls sideways.
                minWidth={560}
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
                              label: t('patterns.wordTable.gap', { target: gap.target }),
                              target: gap.target
                          }
                }
                empty={
                    empty === undefined ? undefined : (
                        <EmptyState
                            size="compact"
                            heading={t(`patterns.wordTable.empty.${empty}`)}
                            description={emptyHint}
                            action={emptyAction}
                        />
                    )
                }
                {...props}
            />
            <Tooltip.Root handle={playTooltip}>
                {({ payload }) => (
                    <Tooltip.Popup>
                        {payload === undefined ? null : t(reasons[payload])}
                    </Tooltip.Popup>
                )}
            </Tooltip.Root>
            {/* Hidden, not sr-only: aria-describedby still reads them, and browsing skips them. */}
            <span id={cell.reasonIds.unrecognized} hidden>
                {t(reasons.unrecognized)}
            </span>
            <span id={cell.reasonIds.audioOff} hidden>
                {t(reasons.audioOff)}
            </span>
        </CellContext>
    );
}
