import { WORD_SEARCH_MAX_LENGTH } from '@michigo/core/schemas';
import { Download, Funnel, Search } from 'lucide-react';
import { type Ref, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Separator } from '@/components/ui/separator';
import { textLang } from '@/lib/lang';
import { cn } from '@/lib/utils';

import { AddFilterMenu, type FilterProperty } from './filter-pills';
import { ScopePicker, type ScopePickerProps } from './scope-picker';

export type KnownValue = 'unknown' | 'gap' | 'known' | 'all';

export interface WordViewBarProps {
    /** A tree to pick from in a Project, `'source'` when fixed to a Source, absent in the Word Bank. */
    scope?: ScopePickerProps['scope'];
    onScopeChange?: (id: string) => void;
    known: KnownValue;
    /** The counts in the Scope, which ignore the pills and the search text. None while they load. */
    knownCounts?: Record<KnownValue, number>;
    onKnownChange: (value: KnownValue) => void;
    search?: string;
    searchOpen?: boolean;
    /** Shows the search. */
    onSearchChange?: (text: string) => void;
    onSearchOpenChange?: (open: boolean) => void;
    pillCount?: number;
    /** What the property menu offers, as in `FilterPills`. */
    addable?: FilterProperty[];
    /** Shows Filter. */
    onAddFilter?: (property: FilterProperty) => void;
    /** The Filter button, which stays when a pill with the focus goes. */
    filterRef?: Ref<HTMLButtonElement>;
    /** Shows Export CSV. */
    onExport?: () => void;
    /** The export runs, so Export CSV does nothing meanwhile. */
    exporting?: boolean;
    className?: string;
}

const knownValues = ['unknown', 'gap', 'known', 'all'] as const;

/** The first row of a word view: Scope, the Known value, search, Filter and Export CSV. */
export function WordViewBar({
    scope,
    onScopeChange,
    known,
    knownCounts,
    onKnownChange,
    search = '',
    searchOpen = false,
    onSearchChange,
    onSearchOpenChange,
    pillCount = 0,
    addable = [],
    onAddFilter,
    filterRef,
    onExport,
    exporting = false,
    className
}: WordViewBarProps) {
    const { t } = useTranslation();
    // Set when the field opens or closes from a key or a click, so focus follows to the new element.
    const moveFocus = useRef(false);
    const focus = (element: HTMLElement | null) => {
        if (element !== null && moveFocus.current) {
            moveFocus.current = false;
            element.focus();
        }
    };
    const close = () => {
        moveFocus.current = true;
        onSearchOpenChange?.(false);
    };

    return (
        <div className={cn('flex flex-wrap items-center gap-2', className)}>
            {scope === undefined ? null : (
                <>
                    <ScopePicker
                        scope={scope}
                        onScopeChange={onScopeChange}
                        formatCount={count => t('patterns.wordViewBar.words', { count })}
                    />
                    <Separator orientation="vertical" />
                </>
            )}
            <SegmentedControl
                aria-label={t('patterns.wordViewBar.known')}
                options={knownValues
                    .filter(value => scope !== undefined || value !== 'gap')
                    .map(value => ({
                        value,
                        label: t(`patterns.wordViewBar.knownValues.${value}`),
                        count:
                            knownCounts === undefined
                                ? undefined
                                : t('patterns.wordViewBar.count', { count: knownCounts[value] })
                    }))}
                value={known}
                onChange={onKnownChange}
            />
            {onSearchChange === undefined ? null : searchOpen ? (
                <SearchField
                    ref={focus}
                    aria-label={t('patterns.wordViewBar.search')}
                    className="ml-auto w-60"
                    lang={textLang(search)}
                    maxLength={WORD_SEARCH_MAX_LENGTH}
                    value={search}
                    onChange={event => onSearchChange(event.target.value)}
                    onKeyDown={event => {
                        // While an IME converts text, Escape belongs to it.
                        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                            // Escape closes the search only, not an open Side panel or dialog around it.
                            event.stopPropagation();
                            onSearchChange('');
                            close();
                        }
                    }}
                    // The field stays open while it holds text.
                    onBlur={event => {
                        if (event.target.value === '') {
                            onSearchOpenChange?.(false);
                        }
                    }}
                />
            ) : (
                <Button
                    ref={focus}
                    variant="ghost"
                    icon={28}
                    aria-label={t('patterns.wordViewBar.search')}
                    className="ml-auto"
                    onClick={() => {
                        moveFocus.current = true;
                        onSearchOpenChange?.(true);
                    }}
                >
                    <Search aria-hidden />
                </Button>
            )}
            {onAddFilter === undefined ? null : (
                <AddFilterMenu
                    addable={addable}
                    onAdd={onAddFilter}
                    trigger={<Button ref={filterRef} size="sm" />}
                >
                    <Funnel aria-hidden />
                    {t('patterns.wordViewBar.filter')}
                    {pillCount === 0 ? null : (
                        <Badge tone="muted">
                            <span aria-hidden>
                                {t('patterns.wordViewBar.count', { count: pillCount })}
                            </span>
                            <span className="sr-only">
                                {t('patterns.wordViewBar.filterActive', { count: pillCount })}
                            </span>
                        </Badge>
                    )}
                </AddFilterMenu>
            )}
            {onExport === undefined ? null : (
                <Button
                    size="sm"
                    aria-disabled={exporting || undefined}
                    aria-busy={exporting || undefined}
                    onClick={exporting ? undefined : onExport}
                >
                    <Download aria-hidden />
                    {t('patterns.wordViewBar.export')}
                </Button>
            )}
        </div>
    );
}
