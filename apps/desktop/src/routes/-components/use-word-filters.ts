import {
    type FilterValues,
    PartOfSpeechSchema,
    WordKindSchema,
    type WordView
} from '@michigo/core/schemas';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { FilterPill, FilterProperty } from '@/components/patterns/filter-pills';
import { orpc } from '@/lib/rpc';

import {
    type WordFilter,
    type WordFilterProperty,
    type WordViewState,
    changeWordView,
    useWordViewState
} from './word-view-state';

// The other properties come with the features that give them.
const properties: readonly WordFilterProperty[] = ['partOfSpeech', 'kind'];
const isStored = (property: FilterProperty): property is WordFilterProperty =>
    properties.some(stored => stored === property);
const noValues: FilterValues = { partOfSpeech: [], kind: [] };

/** The search and the filters as main takes them. A filter without a value is none yet. */
export function filterInput({ search, filters }: Pick<WordViewState, 'search' | 'filters'>) {
    const has = (property: WordFilterProperty) => (value: string) =>
        filters.some(filter => filter.property === property && filter.values.includes(value));
    const partOfSpeech = PartOfSpeechSchema.options.filter(has('partOfSpeech'));
    const kind = WordKindSchema.options.filter(has('kind'));

    return {
        ...(search.trim() === '' ? {} : { search }),
        ...(partOfSpeech.length === 0 ? {} : { partOfSpeech }),
        ...(kind.length === 0 ? {} : { kind })
    };
}

/** The search and the pills of a word view: what they show, and what each change does. */
export function useWordFilters(viewId: string, view: WordView) {
    const { t } = useTranslation();
    const { search, filters: stored } = useWordViewState(viewId);
    const [searchOpen, setSearchOpen] = useState(search !== '');
    const [openPill, setOpenPill] = useState<WordFilter>();
    // A pill without a value is no filter, so it goes when it closes or when the learner leaves.
    const filters = stored.filter(
        ({ property, values }) => values.length > 0 || property === openPill?.property
    );
    const isFiltered = Object.keys(filterInput({ search, filters })).length > 0;
    const filterButton = useRef<HTMLButtonElement>(null);
    const hadFilters = useRef(false);

    // The control that took a filter away goes along with it, and must not take the focus with it.
    useEffect(() => {
        const frame = requestAnimationFrame(() => {
            if (document.activeElement === document.body && hadFilters.current) {
                filterButton.current?.focus();
            }
            hadFilters.current = isFiltered || filters.length > 0;
        });

        return () => {
            cancelAnimationFrame(frame);
        };
    }, [isFiltered, filters.length]);
    // Only an open pill shows the counts.
    const read = useQuery({
        ...orpc.words.filterValues.queryOptions({ input: view, enabled: openPill !== undefined }),
        placeholderData: keepPreviousData
    });
    const labels = new Map<string, string>([
        ...PartOfSpeechSchema.options.map(
            value => [value, t(`wordView.partOfSpeech.${value}`)] as const
        ),
        ...WordKindSchema.options.map(value => [value, t(`wordView.kind.${value}`)] as const)
    ]);
    const setFilters = (next: readonly WordFilter[]) => {
        changeWordView(viewId, { filters: next });
    };
    const remove = (property: FilterProperty) => {
        setFilters(filters.filter(filter => filter.property !== property));
    };
    const pills = filters.map(({ property, values }): FilterPill => {
        const counted: readonly { value: string; count: number }[] = (read.data ?? noValues)[
            property
        ];
        const isOpen = openPill?.property === property;
        // A chosen value that no word has any more stays while the menu is open, so that the learner
        // can take it away and choose it again.
        const gone = [...new Set([...(isOpen ? openPill.values : []), ...values])].filter(
            value => !counted.some(one => one.value === value)
        );

        return {
            property,
            open: isOpen,
            state: read.isError ? 'failed' : read.isPending ? 'loading' : undefined,
            values: [...counted, ...gone.map(value => ({ value, count: 0 }))].map(
                ({ value, count }) => ({
                    value,
                    count,
                    label: labels.get(value) ?? value,
                    checked: values.includes(value)
                })
            )
        };
    });
    const addable = properties.filter(
        property => !filters.some(filter => filter.property === property)
    );
    const onAdd = (property: FilterProperty) => {
        if (isStored(property)) {
            const added = { property, values: [] };
            setFilters([...filters, added]);
            setOpenPill(added);
        }
    };
    const clear = () => {
        setSearchOpen(false);
        changeWordView(viewId, { filters: [], search: '' });
    };

    return {
        read,
        isFiltered,
        clear,
        bar: {
            search,
            searchOpen,
            onSearchChange: (text: string) => {
                changeWordView(viewId, { search: text });
            },
            onSearchOpenChange: setSearchOpen,
            pillCount: pills.length,
            filterRef: filterButton,
            addable,
            onAddFilter: onAdd
        },
        pills: {
            pills,
            addable,
            onAdd,
            onOpenChange: (property: FilterProperty, open: boolean) => {
                setOpenPill(
                    open ? filters.find(filter => filter.property === property) : undefined
                );
            },
            onValuesChange: (property: FilterProperty, values: string[]) => {
                setFilters(
                    filters.map(filter =>
                        filter.property === property ? { ...filter, values } : filter
                    )
                );
            },
            onRemove: remove,
            onClear: clear
        }
    };
}
