import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
    FilterPills,
    type FilterPill,
    type FilterProperty,
    type FilterValue,
    type RankRange
} from '@/components/patterns/filter-pills';
import type { ScopePickerProps } from '@/components/patterns/scope-picker';
import { SelectionBar, type SelectionActionKind } from '@/components/patterns/selection-bar';
import { SidePanel } from '@/components/patterns/side-panel';
import { WordDetail, type CardQueueState } from '@/components/patterns/word-detail';
import { WordTable, type WordTableView } from '@/components/patterns/word-table';
import { WordViewBar, type KnownValue } from '@/components/patterns/word-view-bar';
import { Button } from '@/components/ui/button';
import type { DataTableSelection, DataTableSort } from '@/components/ui/data-table';
import { ConfirmDialog } from '@/components/ui/dialog';
import * as Menu from '@/components/ui/menu';
import { useToastManager } from '@/components/ui/toast';
import { fakeWordDetail, wordLists, type FakeWordRow } from '@/fake/words';
import { textLang } from '@/lib/lang';
import { useWidth } from '@/lib/use-width';
import { cn } from '@/lib/utils';

import {
    byKnown,
    gapWords,
    matching,
    selectedIds,
    sorted,
    valuesOf,
    type ActiveFilter,
    type ValueProperty
} from './word-view-rows';

export interface WordViewProps {
    view: WordTableView;
    /** Every word of the Scope, whatever the Known value and the filters. */
    rows: readonly FakeWordRow[];
    /** The Scope picker of a Project, `'source'` for a Source, absent in the Word Bank and a list. */
    scope?: ScopePickerProps['scope'];
    onScopeChange?: (id: string) => void;
    defaultKnown: KnownValue;
    defaultSort: DataTableSort;
    /** The Coverage target, for the Gap words line of a Project or a Source. */
    target?: number;
    /** The property menu, in the order the view offers it. */
    properties: readonly FilterProperty[];
    /** The bulk actions the view offers. */
    actions: readonly SelectionActionKind[];
    onAddWord?: () => void;
    /** Takes the words out of the Word List the view shows; the caller drops them from `rows`. */
    onRemoveFromList?: (ids: ReadonlySet<string>) => void;
    /** Shows Export CSV in the bar; a page that exports from its header leaves it out. */
    exportable?: boolean;
    /** Coverage has reached the target, so the view has no Gap words. */
    targetReached?: boolean;
    /**
     * A Known value an entry point opens the view with, such as Show Gap words. `key` names the
     * navigation that carried it, so each new one applies once and the rest of the state stays.
     */
    preset?: { known: KnownValue; key: string };
    /** Layout only; the view fills a column of the page. */
    className?: string;
}

const noRange: RankRange = { from: null, to: null, includeUnranked: true };
const emptySelection: DataTableSelection = { kind: 'ids', ids: new Set() };

// Below this width the table drops to its narrow columns.
const narrowWidth = 960;

/**
 * One word view: the bar, the filter pills, the selection bar, the Word table and the Word
 * detail in a side panel. It keeps its view state for as long as it is mounted.
 */
export function WordView({
    view,
    rows,
    scope,
    onScopeChange,
    defaultKnown,
    defaultSort,
    target,
    properties,
    actions,
    onAddWord,
    exportable = true,
    onRemoveFromList,
    targetReached = false,
    preset,
    className
}: WordViewProps) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    // shortcut: view state and edits live in this component, until the word features keep the
    // view state per view and write edits to main.
    const [known, setKnown] = useState(preset?.known ?? defaultKnown);
    const [search, setSearch] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const [filters, setFilters] = useState<ActiveFilter[]>([]);
    const [openPill, setOpenPill] = useState<FilterProperty>();
    const [sort, setSort] = useState(defaultSort);
    const [selection, setSelection] = useState<DataTableSelection>(emptySelection);
    const [openWordId, setOpenWordId] = useState<string>();
    const [knownOverrides, setKnownOverrides] = useState<ReadonlyMap<string, boolean>>(new Map());
    const [queued, setQueued] = useState<ReadonlySet<string>>(new Set());
    const [deleteOpen, setDeleteOpen] = useState(false);
    // Kept apart from the selection, so the title holds while the dialog fades out.
    const [deleteCount, setDeleteCount] = useState(0);
    const [presetKey, setPresetKey] = useState(preset?.key);
    const root = useRef<HTMLDivElement>(null);
    const width = useWidth(root);
    // The open word's button, read as the panel closes, while its row is still marked open.
    const openWordButton = useRef<HTMLElement | null>(null);
    const deleted = useRef(false);

    // A new preset sets only the Known value, as the spec says, and clears the selection.
    if (preset !== undefined && preset.key !== presetKey) {
        setPresetKey(preset.key);
        setKnown(preset.known);
        setSelection(emptySelection);
    }

    const scoped = useMemo(
        () => rows.map(row => ({ ...row, known: knownOverrides.get(row.id) ?? row.known })),
        [rows, knownOverrides]
    );
    const gapIds = useMemo(() => gapWords(scoped, targetReached), [scoped, targetReached]);
    const ofKnown = useMemo(() => byKnown(scoped, known, gapIds), [scoped, known, gapIds]);
    const shown = useMemo(
        () => sorted(matching(ofKnown, filters, search), sort),
        [ofKnown, filters, search, sort]
    );
    const knownCounts = {
        unknown: scoped.filter(row => !row.known).length,
        gap: gapIds.size,
        known: scoped.filter(row => row.known).length,
        all: scoped.length
    };
    // Only rows still on screen count, so a word that a Known switch moved away is not reached.
    const reached = useMemo(() => selectedIds(selection, shown), [selection, shown]);
    // The table's selection without the rows a Known switch moved away, memoized so its rows
    // keep their memo.
    const visibleSelection = useMemo<DataTableSelection>(() => {
        const ids = new Set(shown.map(row => row.id));

        return selection.kind === 'ids'
            ? { kind: 'ids', ids: reached }
            : { kind: 'all', except: new Set([...selection.except].filter(id => ids.has(id))) };
    }, [selection, shown, reached]);
    const count = reached.size;
    const openRow = scoped.find(row => row.id === openWordId);
    const defaultOrder = sort.id === defaultSort.id && sort.desc === defaultSort.desc;
    // The line sits under the Gap words while the view lists unknown words in Occurrence order.
    const gapAfter =
        target !== undefined && known === 'unknown' && defaultOrder
            ? shown.filter(row => gapIds.has(row.id)).length
            : undefined;

    // A change to the Scope, the Known value, a pill or the search text clears the selection, so a
    // bulk action never reaches a row the learner cannot see. A sort keeps it.
    const changeView = (apply: () => void) => {
        apply();
        setSelection(emptySelection);
    };
    const setKnownOf = (ids: Iterable<string>, value: boolean) => {
        setKnownOverrides(current => {
            const next = new Map(current);

            for (const id of ids) {
                next.set(id, value);
            }

            return next;
        });
    };
    // The table's select-all box, or the checked Known value when the view is empty and has no
    // table header.
    const headerCheckbox = () =>
        root.current?.querySelector<HTMLElement>('thead [role="checkbox"]') ??
        root.current?.querySelector<HTMLElement>('input[type="radio"]:checked') ??
        null;
    // The selection bar leaves with the selection, so focus moves to the table's select-all box.
    const focusTable = () => {
        requestAnimationFrame(() => {
            headerCheckbox()?.focus();
        });
    };
    const clearSelection = () => {
        setSelection(emptySelection);
        focusTable();
    };
    const done = (
        key: 'listed' | 'queued' | 'named' | 'stopped' | 'removed',
        words: number,
        name = ''
    ) => {
        toasts.add({ title: t(`wordView.done.${key}`, { count: words, name }), type: 'success' });
        clearSelection();
    };

    const labels = {
        kind: {
            word: t('wordView.kind.word'),
            compound: t('wordView.kind.compound'),
            unrecognized: t('wordView.kind.unrecognized')
        },
        names: { only: t('wordView.names.only'), without: t('wordView.names.without') },
        likelyName: { yes: t('wordView.likelyName.yes'), no: t('wordView.likelyName.no') },
        partOfSpeech: {
            noun: t('wordView.partOfSpeech.noun'),
            verb: t('wordView.partOfSpeech.verb'),
            adjective: t('wordView.partOfSpeech.adjective'),
            adverb: t('wordView.partOfSpeech.adverb'),
            expression: t('wordView.partOfSpeech.expression'),
            name: t('wordView.partOfSpeech.name')
        }
    } satisfies Partial<Record<ValueProperty, Record<string, string>>>;
    const valueLabel = (property: ValueProperty, value: string): string => {
        if (property === 'jlpt') {
            return value === 'none'
                ? t('wordView.noLevel')
                : t('patterns.wordTable.level', { level: Number(value) });
        }

        return property === 'wordList'
            ? value
            : (new Map(Object.entries(labels[property])).get(value) ?? value);
    };
    const pills: FilterPill[] = filters.map(filter => {
        const open = openPill === filter.property;

        if (filter.property === 'frequency') {
            return { property: 'frequency', open, range: filter.range };
        }
        const { property } = filter;
        const counts = new Map<string, number>();

        for (const row of ofKnown) {
            for (const value of valuesOf(row, property)) {
                counts.set(value, (counts.get(value) ?? 0) + 1);
            }
        }
        const values: FilterValue[] = [...counts.keys()]
            .toSorted((a, b) => (a === 'none' ? 1 : b === 'none' ? -1 : b.localeCompare(a)))
            .map(value => ({
                value,
                label: valueLabel(property, value),
                lang: property === 'wordList' ? textLang(value) : undefined,
                count: counts.get(value) ?? 0,
                checked: filter.values.includes(value),
                separated: value === 'none'
            }));

        return { property, open, values };
    });
    const addable = properties.filter(
        property => !filters.some(filter => filter.property === property)
    );
    const columnLabels = new Map<string, string>(
        (
            [
                'word',
                'reading',
                'meaning',
                'occurrences',
                'sources',
                'jlpt',
                'frequencyRank',
                'known'
            ] as const
        ).map(id => [id, t(`patterns.wordTable.columns.${id}`)])
    );
    const sortLabel = t(sort.desc ? 'wordView.sortDesc' : 'wordView.sortAsc', {
        column: columnLabels.get(sort.id) ?? sort.id
    });
    const unrecognized = shown.filter(row => row.kind === 'unrecognized').length;
    const summary = t(`wordView.summary.${known}`, { count: shown.length, total: ofKnown.length });
    const toAdd = [...reached].filter(id => !queued.has(id)).length;
    const addFilter = (property: FilterProperty) => {
        changeView(() => {
            setFilters(current => [
                ...current,
                property === 'frequency' ? { property, range: noRange } : { property, values: [] }
            ]);
            setOpenPill(property);
        });
    };

    return (
        <div ref={root} className={cn('relative', className ?? 'flex min-h-100 flex-1')}>
            <div className="flex min-w-0 flex-1 flex-col gap-3">
                <WordViewBar
                    scope={scope}
                    onScopeChange={id => {
                        changeView(() => onScopeChange?.(id));
                    }}
                    known={known}
                    knownCounts={knownCounts}
                    onKnownChange={value => {
                        changeView(() => {
                            setKnown(value);
                        });
                    }}
                    search={search}
                    searchOpen={searchOpen}
                    onSearchChange={text => {
                        changeView(() => {
                            setSearch(text);
                        });
                    }}
                    onSearchOpenChange={setSearchOpen}
                    pillCount={pills.length}
                    addable={addable}
                    onAddFilter={addFilter}
                    // The open panel leaves the bar no room for Export CSV, as the canvas draws it.
                    onExport={
                        exportable && openRow === undefined
                            ? () => {
                                  toasts.add({
                                      title: t('wordView.exported', { count: shown.length })
                                  });
                              }
                            : undefined
                    }
                />
                {pills.length === 0 && defaultOrder ? null : (
                    <FilterPills
                        pills={pills}
                        addable={addable}
                        sort={
                            defaultOrder
                                ? undefined
                                : {
                                      label: sortLabel,
                                      defaultLabel:
                                          columnLabels.get(defaultSort.id) ?? defaultSort.id
                                  }
                        }
                        onAdd={addFilter}
                        onOpenChange={(property, open) => {
                            setOpenPill(open ? property : undefined);
                        }}
                        onValuesChange={(property, values) => {
                            changeView(() => {
                                setFilters(current =>
                                    current.map(filter =>
                                        filter.property === property &&
                                        filter.property !== 'frequency'
                                            ? { property: filter.property, values }
                                            : filter
                                    )
                                );
                            });
                        }}
                        onRangeChange={range => {
                            changeView(() => {
                                setFilters(current =>
                                    current.map(filter =>
                                        filter.property === 'frequency'
                                            ? { property: 'frequency', range }
                                            : filter
                                    )
                                );
                            });
                        }}
                        onRemove={property => {
                            changeView(() => {
                                setFilters(current =>
                                    current.filter(filter => filter.property !== property)
                                );
                            });
                        }}
                        onResetSort={() => {
                            setSort(defaultSort);
                        }}
                        onClear={() => {
                            changeView(() => {
                                setFilters([]);
                            });
                        }}
                    />
                )}
                {count === 0 ? null : (
                    <SelectionBar
                        count={count}
                        allMatching={selection.kind === 'all' && selection.except.size === 0}
                        onMarkKnown={
                            actions.includes('markKnown')
                                ? () => {
                                      setKnownOf(reached, true);
                                      clearSelection();
                                  }
                                : undefined
                        }
                        onRemoveFromList={
                            actions.includes('removeFromList') && onRemoveFromList !== undefined
                                ? () => {
                                      onRemoveFromList(reached);
                                      done('removed', count);
                                  }
                                : undefined
                        }
                        onMarkUnknown={
                            actions.includes('markUnknown')
                                ? () => {
                                      setKnownOf(reached, false);
                                      clearSelection();
                                  }
                                : undefined
                        }
                        wordListMenu={
                            actions.includes('addToWordList') ? (
                                <Menu.Popup aria-label={t('wordView.wordLists')}>
                                    {wordLists.map(list => (
                                        <Menu.Item
                                            key={list.id}
                                            onClick={() => {
                                                done('listed', count, list.name);
                                            }}
                                        >
                                            <span lang={textLang(list.name)}>{list.name}</span>
                                        </Menu.Item>
                                    ))}
                                </Menu.Popup>
                            ) : undefined
                        }
                        onAddToNames={
                            actions.includes('addToNames')
                                ? () => {
                                      done('named', count);
                                  }
                                : undefined
                        }
                        onAddToStopwords={
                            actions.includes('addToStopwords')
                                ? () => {
                                      done('stopped', count);
                                  }
                                : undefined
                        }
                        onAddToCardQueue={
                            actions.includes('addToCardQueue')
                                ? () => {
                                      setQueued(current => new Set([...current, ...reached]));
                                      done('queued', toAdd);
                                  }
                                : undefined
                        }
                        cardQueueToAdd={toAdd}
                        onDelete={
                            actions.includes('delete')
                                ? () => {
                                      deleted.current = false;
                                      setDeleteCount(count);
                                      setDeleteOpen(true);
                                  }
                                : undefined
                        }
                    />
                )}
                <div className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span>
                        {unrecognized === 0
                            ? summary
                            : t('wordView.withUnrecognized', { count: unrecognized, summary })}
                    </span>
                    {shown.length === 0 || selection.kind === 'all' ? null : (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                                setSelection({ kind: 'all', except: new Set() });
                            }}
                        >
                            {t('wordView.selectAll', { count: shown.length })}
                        </Button>
                    )}
                    {defaultOrder && openRow === undefined ? (
                        <span className="ml-auto text-muted">
                            {t('wordView.sortedBy', { order: sortLabel })}
                        </span>
                    ) : null}
                </div>
                <WordTable
                    // Room for a few words in a small or zoomed window, where the page then scrolls too.
                    className="min-h-60 flex-1"
                    view={view}
                    // A narrow window keeps the key columns, as the panel does.
                    columnSet={
                        openRow === undefined
                            ? width !== undefined && width < narrowWidth
                                ? 'narrow'
                                : 'full'
                            : 'panel'
                    }
                    rowCount={shown.length}
                    getRow={index => shown[index]}
                    sort={sort}
                    onSortChange={setSort}
                    selection={visibleSelection}
                    onSelectionChange={setSelection}
                    gap={
                        gapAfter === undefined || target === undefined
                            ? undefined
                            : { after: gapAfter, target }
                    }
                    openWordId={openWordId}
                    onOpenWord={setOpenWordId}
                    onPlay={() => undefined}
                    onKnownChange={(id, value) => {
                        setKnownOf([id], value);
                    }}
                    empty={
                        pills.length > 0 || search !== ''
                            ? 'noMatch'
                            : known === 'unknown'
                              ? 'allKnown'
                              : known === 'known'
                                ? 'noneKnown'
                                : known === 'gap'
                                  ? 'gapWords'
                                  : 'emptyList'
                    }
                    onClearFilters={() => {
                        changeView(() => {
                            setFilters([]);
                            setSearch('');
                        });
                    }}
                    onAddWord={onAddWord}
                    summary={summary}
                />
            </div>
            <SidePanel
                // Zoomed in, the table has no room left beside the panel.
                mode={width !== undefined && width < 560 ? 'over' : 'docked'}
                open={openRow !== undefined}
                onClose={() => {
                    openWordButton.current =
                        root.current?.querySelector<HTMLElement>(
                            'tr[aria-current] button:not([aria-label])'
                        ) ?? null;
                    setOpenWordId(undefined);
                }}
                // Back to the word that is open now, which may not be the one that opened the
                // panel; to the table when a Known switch moved that word out of the view.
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

                    return openWordButton.current?.isConnected === true
                        ? openWordButton.current
                        : headerCheckbox();
                }}
                aria-label={t('wordView.detail')}
            >
                {openRow === undefined ? null : (
                    <WordDetail
                        {...fakeWordDetail(openRow)}
                        known={openRow.known}
                        cardQueue={
                            queued.has(openRow.id) ? 'queued' : ('none' satisfies CardQueueState)
                        }
                        onKnownChange={value => {
                            setKnownOf([openRow.id], value);
                        }}
                        onAddToCardQueue={() => {
                            setQueued(current => new Set([...current, openRow.id]));
                        }}
                        onRemoveFromCardQueue={() => {
                            setQueued(
                                current => new Set([...current].filter(id => id !== openRow.id))
                            );
                        }}
                        onPlay={() => undefined}
                    />
                )}
            </SidePanel>
            <ConfirmDialog
                open={deleteOpen}
                onClose={() => {
                    setDeleteOpen(false);
                }}
                // After a delete the selection bar is gone, so focus goes to the table.
                finalFocus={() => (deleted.current ? headerCheckbox() : true)}
                tone="danger"
                title={t('wordAction.title.delete', { count: deleteCount })}
                confirmLabel={t('wordAction.confirm.delete', { count: deleteCount })}
                cancelLabel={t('wordView.cancel')}
                // shortcut: nothing is deleted, until the word features delete words in main.
                onConfirm={() => {
                    deleted.current = true;
                    setDeleteOpen(false);
                    setSelection(emptySelection);
                }}
            >
                <p>{t('wordAction.body.delete', { count: deleteCount })}</p>
            </ConfirmDialog>
        </div>
    );
}
