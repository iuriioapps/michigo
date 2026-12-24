import type { WordPage, WordScope, WordView } from '@michigo/core/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LoadError } from '@/components/features/load-error';
import { FilterPills } from '@/components/patterns/filter-pills';
import { SidePanel } from '@/components/patterns/side-panel';
import { WordTable } from '@/components/patterns/word-table';
import { WordViewBar } from '@/components/patterns/word-view-bar';
import { Button } from '@/components/ui/button';
import type { DataTableSelection } from '@/components/ui/data-table';
import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { textLang } from '@/lib/lang';
import { focusKnown } from '@/lib/focus-known';
import { orpc } from '@/lib/rpc';
import { useWidth } from '@/lib/use-width';

import { StoredWord } from './stored-word';
import { useOpenWord } from './use-open-word';
import { useIsWordActionPending } from './use-word-action';
import { useWordExport } from './use-word-export';
import { filterInput, useWordFilters } from './use-word-filters';
import { useWordWindow } from './use-word-window';
import { WordSelection } from './word-selection';
import {
    WORD_BANK,
    type WordViewState,
    changeWordView,
    defaultWordView,
    useWordViewState
} from './word-view-state';

// Below this width the table drops to its narrow columns.
const narrowWidth = 960;
const sortable = ['word', 'occurrences', 'sources', 'known'] as const;
const emptyOf = { unknown: 'allKnown', gap: 'gapWords', known: 'noneKnown' } as const;
const noSelection: DataTableSelection = { kind: 'ids', ids: new Set() };
const noRange = () => undefined;

/** The stored words of a Project, of one Source or of the Word Bank, with the Word detail beside them. */
export function StoredWords({
    projectId,
    sourceId,
    name,
    onAddWord
}: {
    /** Without one, the Word Bank. */
    projectId?: string;
    sourceId?: string;
    /** The name of the Project, or the title that the Source had when its text was read. */
    name: string;
    /** What an empty Word Bank offers. */
    onAddWord?: () => void;
}) {
    const { t } = useTranslation();
    const viewId = sourceId ?? projectId ?? WORD_BANK;
    const isWordBank = viewId === WORD_BANK;
    const view = useWordViewState(viewId);
    const { known, sort } = view;
    const { tree, holds, nameOf } = useScopeTree(projectId, sourceId === undefined);
    // A group or a Source can go while the view keeps it.
    const part = view.scope !== undefined && holds(view.scope.id) ? view.scope : undefined;
    const scope: WordScope = isWordBank
        ? { kind: 'wordBank' }
        : (part ?? { kind: sourceId === undefined ? 'project' : 'source', id: viewId });

    const input = { input: { id: part?.id ?? viewId } };
    const coverageOf = {
        project: orpc.coverage.ofProject.queryOptions(input),
        group: orpc.coverage.ofGroup.queryOptions(input),
        source: orpc.coverage.ofSource.queryOptions(input)
    };
    const ofProject = useQuery({ ...coverageOf.project, enabled: scope.kind === 'project' });
    const ofGroup = useQuery({ ...coverageOf.group, enabled: scope.kind === 'group' });
    const ofSource = useQuery({ ...coverageOf.source, enabled: scope.kind === 'source' });
    const ofWordBank = useQuery(orpc.words.count.queryOptions({ enabled: isWordBank }));
    const counted = {
        project: ofProject,
        group: ofGroup,
        source: ofSource,
        // It has no Coverage.
        wordBank: undefined
    }[scope.kind];
    const coverage = counted?.data;

    const listed: WordView = { scope, known, ...filterInput(view) };
    const listedKey = JSON.stringify(listed);
    const filters = useWordFilters(viewId, listed);
    const { isExporting, exportWords } = useWordExport();
    const words = useWordWindow({ ...listed, sort });
    const { open, reveal, openWord, close, onPromoted, onKeyDown } = useOpenWord(
        `${listedKey} ${JSON.stringify(sort)}`,
        words
    );
    const openButton = useRef<HTMLElement>(null);
    const root = useRef<HTMLDivElement>(null);
    const width = useWidth(root);
    const isNarrow = width !== undefined && width < narrowWidth;
    const isDocked = open !== undefined && !isNarrow;
    const { setKnown, keepFocus } = useSetKnown(root, words.total);
    const [selection, setSelection] = useSelection(
        // The rows change when an action ends, so what was selected meanwhile goes too.
        `${listedKey} ${String(useIsWordActionPending())}`,
        words.isCurrent
    );
    const clearSelection = () => {
        setSelection(noSelection);
    };
    // The box that selects all, or the chosen Known value when the table is empty.
    const getFocusTarget = () =>
        root.current?.querySelector<HTMLElement>('thead [role="checkbox"]') ??
        root.current?.querySelector<HTMLElement>('input:checked') ??
        null;
    const change = (next: Partial<WordViewState>) => {
        changeWordView(viewId, next);
    };

    // A table that lists other words starts at its first row.
    useEffect(() => {
        root.current?.querySelector('table')?.parentElement?.scrollTo({ top: 0 });
        // oxlint-disable-next-line react/exhaustive-effect-dependencies -- each of them lists other words.
    }, [listedKey, sort]);

    const changeKnown = (id: string, value: boolean) => {
        setKnown(Number(id), value);
        if (known === 'gap' || (selection.kind === 'all' && selection.except.has(id))) {
            // Other words can leave the Gap words with this one. And a word that was left
            // out must not become selected when it comes back.
            clearSelection();
        } else if (known !== 'all') {
            setSelection(without(selection, id));
        }
    };

    const { sort: defaultSort } = defaultWordView(viewId);
    const isDefault = sort.by === defaultSort.by && sort.desc === defaultSort.desc;
    const columns = {
        word: t('patterns.wordTable.columns.word'),
        reading: t('patterns.wordTable.columns.reading'),
        occurrences: t('patterns.wordTable.columns.occurrences'),
        sources: t('patterns.wordTable.columns.sources'),
        known: t('patterns.wordTable.columns.known')
    };
    const order = t(sort.desc ? 'wordView.sortDesc' : 'wordView.sortAsc', {
        column: columns[sort.by]
    });
    const size =
        coverage ??
        (ofWordBank.data && {
            words: ofWordBank.data.words,
            knownWords: ofWordBank.data.known,
            gapWords: 0
        });
    const knownCounts = size && {
        unknown: size.words - size.knownWords,
        gap: size.gapWords,
        known: size.knownWords,
        all: size.words
    };
    const isUnknownInOrder = !isWordBank && known === 'unknown' && isDefault;
    // The line follows the last Gap word that the filters leave.
    const shownGap = useQuery(
        orpc.words.list.queryOptions({
            input: { ...listed, known: 'gap', sort, offset: 0, limit: 1 },
            enabled: filters.isFiltered && isUnknownInOrder
        })
    );
    const gapAfter = filters.isFiltered ? shownGap.data?.total : coverage?.gapWords;
    const total = filters.isFiltered
        ? t(`wordView.summary.${known}`, {
              count: words.total ?? 0,
              total: knownCounts?.[known] ?? 0
          })
        : t(`wordView.total.${known}`, { count: words.total ?? 0 });
    const summary =
        words.total === undefined ||
        !words.isCurrent ||
        (filters.isFiltered && knownCounts === undefined)
            ? undefined
            : words.unrecognized === 0
              ? total
              : t('wordView.withUnrecognized', { count: words.unrecognized, summary: total });

    return (
        <div ref={root} className="relative flex min-h-100 flex-1">
            <div className="flex min-w-0 flex-1 flex-col gap-3">
                <WordViewBar
                    scope={
                        isWordBank
                            ? undefined
                            : sourceId === undefined
                              ? { tree, value: part?.id ?? viewId }
                              : 'source'
                    }
                    onScopeChange={id => {
                        change({
                            scope:
                                id === projectId
                                    ? undefined
                                    : {
                                          kind: tree.groups.some(group => group.id === id)
                                              ? 'group'
                                              : 'source',
                                          id
                                      }
                        });
                    }}
                    known={known}
                    knownCounts={knownCounts}
                    onKnownChange={value => {
                        change({ known: value });
                    }}
                    {...filters.bar}
                    exporting={isExporting}
                    // The open panel leaves the bar no room for it, and the page of the Word Bank has its own.
                    onExport={
                        isDocked || isWordBank
                            ? undefined
                            : () => {
                                  exportWords({
                                      ...listed,
                                      sort,
                                      name: nameOf(part?.id ?? viewId) ?? name
                                  });
                              }
                    }
                />
                {isDefault && filters.pills.pills.length === 0 ? null : (
                    <FilterPills
                        {...filters.pills}
                        sort={
                            isDefault
                                ? undefined
                                : { label: order, defaultLabel: columns[defaultSort.by] }
                        }
                        onRangeChange={noRange}
                        onResetSort={() => {
                            change({ sort: defaultSort });
                        }}
                    />
                )}
                <LoadError query={[words.read, counted ?? ofWordBank, shownGap]} />
                <WordSelection
                    view={listed}
                    selection={selection}
                    total={words.total ?? 0}
                    onClear={clearSelection}
                    onStart={() => {
                        clearSelection();
                        keepFocus();
                    }}
                    getFocusTarget={getFocusTarget}
                />
                <div className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span>{summary}</span>
                    {summary === undefined || !words.total || selection.kind === 'all' ? null : (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                                setSelection({ kind: 'all', except: new Set() });
                                getFocusTarget()?.focus();
                            }}
                        >
                            {t('wordView.selectAll', { count: words.total })}
                        </Button>
                    )}
                    {isDefault && !isDocked ? (
                        <span className="ml-auto text-muted">
                            {t('wordView.sortedBy', { order })}
                        </span>
                    ) : null}
                </div>
                <WordTable
                    // Room for a few words in a small or zoomed window, where the page then scrolls too.
                    className="min-h-60 flex-1"
                    view={isWordBank ? 'wordBank' : sourceId === undefined ? 'project' : 'source'}
                    columnSet={isNarrow ? 'narrow' : isDocked ? 'panel' : 'full'}
                    openWordId={open?.id}
                    onOpenWord={openWord}
                    reveal={reveal}
                    hasReference={false}
                    rowCount={words.total}
                    getRow={words.getRow}
                    onRangeChange={words.onRangeChange}
                    sort={{ id: sort.by, desc: sort.desc }}
                    onSortChange={({ id, desc }) => {
                        const by = sortable.find(column => column === id);

                        if (by !== undefined) {
                            change({ sort: { by, desc } });
                        }
                    }}
                    selection={selection}
                    onSelectionChange={setSelection}
                    gap={
                        coverage !== undefined &&
                        gapAfter !== undefined &&
                        words.isCurrent &&
                        isUnknownInOrder &&
                        // Without a visible Gap word there is none to end after.
                        !(filters.isFiltered && gapAfter === 0)
                            ? { after: gapAfter, target: coverage.target }
                            : undefined
                    }
                    onKnownChange={changeKnown}
                    empty={
                        words.isCurrent
                            ? filters.isFiltered
                                ? 'noMatch'
                                : known === 'all' || size?.words === 0
                                  ? 'noWords'
                                  : emptyOf[known]
                            : undefined
                    }
                    onClearFilters={filters.clear}
                    onAddWord={onAddWord}
                    summary={summary}
                />
            </div>
            <SidePanel
                // A narrow table has no room beside the panel, so it lies over it.
                mode={isNarrow ? 'over' : 'docked'}
                size={isNarrow ? 'narrow' : 'default'}
                open={open !== undefined}
                onClose={() => {
                    openButton.current =
                        root.current?.querySelector<HTMLElement>(
                            'tr[aria-current] button:not([aria-label])'
                        ) ?? null;
                    close();
                }}
                onKeyDown={onKeyDown}
                initialFocus={focusKnown}
                // Back to the word that is open now, or to the table when that word left it.
                finalFocus={() => {
                    const active = document.activeElement;

                    // Focus the learner moved into the page stays where it is.
                    if (
                        active !== null &&
                        active !== document.body &&
                        active.closest('[role="dialog"]') === null
                    ) {
                        return false;
                    }

                    return openButton.current?.isConnected === true
                        ? openButton.current
                        : getFocusTarget();
                }}
                aria-label={t('wordView.detail')}
            >
                {open === undefined ? null : (
                    <StoredWord
                        key={open.key}
                        wordId={open.wordId}
                        text={open.text}
                        known={open.row?.known}
                        onKnownChange={value => {
                            changeKnown(open.id, value);
                        }}
                        onPromoted={onPromoted}
                        onGone={close}
                    />
                )}
            </SidePanel>
        </div>
    );
}

/** The groups and the Sources of a Project, each with the number of its words. */
function useScopeTree(project: string | undefined, hasTree: boolean) {
    const projectId = project ?? '';
    const input = { projectId };
    const enabled = project !== undefined && hasTree;
    const groupList = useQuery(orpc.groups.list.queryOptions({ input, enabled }));
    // Also for the page of a Source, whose own title is read once and can be old.
    const sourceList = useQuery(
        orpc.sources.list.queryOptions({ input, enabled: project !== undefined })
    );
    const groups = groupList.data ?? [];
    const sources = sourceList.data ?? [];
    const counted = useQuery(orpc.coverage.inProject.queryOptions({ input, enabled })).data;
    const whole = useQuery(
        orpc.coverage.ofProject.queryOptions({ input: { id: projectId }, enabled })
    ).data;
    const counts = new Map(counted?.map(({ id, words }) => [id, words]));
    const inGroup = (id: string | undefined) =>
        sources
            .filter(source => source.groupId === id)
            .map(source => ({
                id: source.id,
                title: source.title,
                lang: textLang(source.title),
                count: counts.get(source.id) ?? 0
            }));

    return {
        tree: {
            id: projectId,
            count: whole?.words ?? 0,
            groups: groups.map(({ id, name }) => ({
                id,
                name,
                lang: textLang(name),
                sources: inGroup(id)
            })),
            ungrouped: inGroup(undefined)
        },
        /** The name of a group or the title of a Source. */
        nameOf: (id: string) =>
            groups.find(group => group.id === id)?.name ??
            sources.find(source => source.id === id)?.title,
        /** Also while the lists load, or when they cannot. */
        holds: (id: string) =>
            groupList.data === undefined ||
            sourceList.data === undefined ||
            [...groups, ...sources].some(item => item.id === id)
    };
}

/**
 * The selected rows. Another view starts with none, so an action never reaches a row that the learner
 * cannot see.
 */
function useSelection(view: string, isCurrent: boolean) {
    const [chosen, setChosen] = useState({ view, selection: noSelection });

    if (chosen.view !== view) {
        setChosen({ view, selection: noSelection });
    }

    return [
        chosen.view === view ? chosen.selection : noSelection,
        useCallback(
            (selection: DataTableSelection) => {
                // The rows on screen are still those of the view before.
                if (isCurrent) {
                    setChosen({ view, selection });
                }
            },
            [view, isCurrent]
        )
    ] as const;
}

/** The selection after a selected row has left the view. */
function without(selection: DataTableSelection, id: string): DataTableSelection {
    return selection.kind === 'ids'
        ? { kind: 'ids', ids: new Set([...selection.ids].filter(row => row !== id)) }
        : selection;
}

/** Marks one word Known or not. The switch turns before main has saved it. */
function useSetKnown(root: React.RefObject<HTMLElement | null>, total: number | undefined) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const queryClient = useQueryClient();
    const queryKey = orpc.words.list.key();
    const { mutate } = useMutation(
        orpc.words.setKnown.mutationOptions({
            // One after the other, so the last choice of the learner is the one that stays.
            scope: { id: 'words.setKnown' },
            onMutate: async ({ ids, known }) => {
                // A read that started before would turn the switch back.
                await queryClient.cancelQueries({ queryKey });
                for (const id of ids) {
                    // The panel still shows a word that leaves the list.
                    const wordKey = orpc.words.get.queryKey({ input: { id } });

                    await queryClient.cancelQueries({ queryKey: wordKey });
                    queryClient.setQueryData(wordKey, word => word && { ...word, known });
                }
                queryClient.setQueriesData<WordPage>(
                    { queryKey },
                    page =>
                        page && {
                            ...page,
                            rows: page.rows.map(row =>
                                row.wordId !== undefined && ids.includes(row.wordId)
                                    ? { ...row, known }
                                    : row
                            )
                        }
                );
            },
            // The refresh that follows turns the switch back.
            onError: error => {
                toasts.add({
                    title: t('errors.inline', { code: errorCode(error) }),
                    type: 'error'
                });
            }
        })
    );

    // The row of the switch that was pressed last. Its word can leave the list and take the focus along.
    const pressed = useRef(0);
    useEffect(() => {
        if (pressed.current > 0 && document.activeElement === document.body) {
            // The word that moved up into the row, or else the one above it.
            const next =
                switchIn(root.current, pressed.current) ??
                switchIn(root.current, pressed.current - 1) ??
                root.current?.querySelector<HTMLElement>('input:checked');
            next?.focus();
        }
        pressed.current = 0;
        // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new total says that a word left.
    }, [root, total]);

    return {
        setKnown: (wordId: number, known: boolean) => {
            const row = document.activeElement?.closest('[aria-rowindex]');

            pressed.current = Number(row?.getAttribute('aria-rowindex') ?? 0);
            mutate({ ids: [wordId], known });
        },
        /** For an action that can empty the table while the focus is on its header. */
        keepFocus: () => {
            pressed.current = 1;
        }
    };
}

const switchIn = (root: HTMLElement | null, row: number) =>
    root?.querySelector<HTMLElement>(`[aria-rowindex="${String(row)}"] [role="switch"]`);
