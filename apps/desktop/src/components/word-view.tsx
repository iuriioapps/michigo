import { useMemo, useState } from 'react';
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

import {
    byKnown,
    gapWords,
    matching,
    selectedCount,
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
    /** Layout only; the view fills a column of the page. */
    className?: string;
}

const noRange: RankRange = { from: null, to: null, includeUnranked: true };
const emptySelection: DataTableSelection = { kind: 'ids', ids: new Set() };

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
    className
}: WordViewProps) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    // shortcut: view state and edits live in this component, until the word features keep the
    // view state per view and write edits to main.
    const [known, setKnown] = useState(defaultKnown);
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

    const scoped = useMemo(
        () => rows.map(row => ({ ...row, known: knownOverrides.get(row.id) ?? row.known })),
        [rows, knownOverrides]
    );
    const gapIds = useMemo(() => gapWords(scoped), [scoped]);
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
    const count = selectedCount(selection, shown.length);
    const openRow = scoped.find(row => row.id === openWordId);
    const defaultOrder = sort.id === defaultSort.id && sort.desc === defaultSort.desc;
    // The line sits under the Gap words while the view lists unknown words in Occurrence order.
    const gapAfter =
        target !== undefined &&
        known === 'unknown' &&
        defaultOrder &&
        search === '' &&
        filters.length === 0
            ? shown.filter(row => gapIds.has(row.id)).length
            : undefined;

    // Any change to what the view lists clears the selection, so a bulk action never reaches
    // a row the learner cannot see.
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
    const done = (key: 'listed' | 'queued' | 'named' | 'stopped', name?: string) => {
        toasts.add({
            title: t(`wordView.done.${key}`, { count, name: name ?? '' }),
            type: 'success'
        });
        setSelection(emptySelection);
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
        <div className={className ?? 'flex min-h-0 flex-1'}>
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
                    onExport={() => {
                        toasts.add({ title: t('wordView.exported', { count: shown.length }) });
                    }}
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
                                      setKnownOf(selectedIds(selection, shown), true);
                                      setSelection(emptySelection);
                                  }
                                : undefined
                        }
                        onMarkUnknown={
                            actions.includes('markUnknown')
                                ? () => {
                                      setKnownOf(selectedIds(selection, shown), false);
                                      setSelection(emptySelection);
                                  }
                                : undefined
                        }
                        wordListMenu={
                            actions.includes('addToWordList') ? (
                                <Menu.Popup>
                                    {wordLists.map(list => (
                                        <Menu.Item
                                            key={list.id}
                                            onClick={() => {
                                                done('listed', list.name);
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
                                      done('named');
                                  }
                                : undefined
                        }
                        onAddToStopwords={
                            actions.includes('addToStopwords')
                                ? () => {
                                      done('stopped');
                                  }
                                : undefined
                        }
                        onAddToCardQueue={
                            actions.includes('addToCardQueue')
                                ? () => {
                                      setQueued(
                                          current =>
                                              new Set([
                                                  ...current,
                                                  ...selectedIds(selection, shown)
                                              ])
                                      );
                                      done('queued');
                                  }
                                : undefined
                        }
                        cardQueueToAdd={
                            [...selectedIds(selection, shown)].filter(id => !queued.has(id)).length
                        }
                        onDelete={
                            actions.includes('delete')
                                ? () => {
                                      setDeleteCount(count);
                                      setDeleteOpen(true);
                                  }
                                : undefined
                        }
                        onClearSelection={() => {
                            setSelection(emptySelection);
                        }}
                    />
                )}
                <div className="flex items-center gap-2 text-[13px]">
                    <span>
                        {t(`wordView.summary.${known}`, {
                            count: shown.length,
                            total: ofKnown.length
                        })}
                        {unrecognized === 0 ? null : (
                            <>
                                {' '}
                                <span className="text-muted">
                                    {t('wordView.unrecognized', { count: unrecognized })}
                                </span>
                            </>
                        )}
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
                    {defaultOrder ? (
                        <span className="ml-auto text-muted">
                            {t('wordView.sortedBy', { order: sortLabel })}
                        </span>
                    ) : null}
                </div>
                <WordTable
                    className="min-h-0 flex-1"
                    view={view}
                    columnSet={openRow === undefined ? 'full' : 'panel'}
                    rowCount={shown.length}
                    getRow={index => shown[index]}
                    sort={sort}
                    onSortChange={setSort}
                    selection={selection}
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
                    summary={t(`wordView.summary.${known}`, {
                        count: shown.length,
                        total: ofKnown.length
                    })}
                />
            </div>
            <SidePanel
                open={openRow !== undefined}
                onClose={() => {
                    setOpenWordId(undefined);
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
                tone="danger"
                title={t('wordView.deleteTitle', { count: deleteCount })}
                confirmLabel={t('wordView.deleteConfirm', { count: deleteCount })}
                cancelLabel={t('wordView.cancel')}
                // shortcut: nothing is deleted, until the word features delete words in main.
                onConfirm={() => {
                    setDeleteOpen(false);
                    setSelection(emptySelection);
                }}
            >
                <p>{t('wordView.deleteBody')}</p>
            </ConfirmDialog>
        </div>
    );
}
