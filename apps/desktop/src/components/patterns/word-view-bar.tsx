import { ChevronDown, Download, Funnel, Search } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import * as Menu from '@/components/ui/menu';
import { SearchField } from '@/components/ui/search-field';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Separator } from '@/components/ui/separator';
import { textLang } from '@/lib/lang';
import { cn } from '@/lib/utils';

import { AddFilterMenu, type FilterProperty } from './filter-pills';

export type KnownValue = 'unknown' | 'gap' | 'known' | 'all';

export interface ScopeSource {
    id: string;
    title: string;
    lang?: string;
    words: number;
}

export interface ScopeGroup {
    id: string;
    name: string;
    lang?: string;
    sources: ScopeSource[];
}

/** The Project at the root, its groups with their Sources, then the Sources with no group. */
export interface ScopeTree {
    id: string;
    words: number;
    groups: ScopeGroup[];
    ungrouped: ScopeSource[];
}

export interface WordViewBarProps {
    /** A tree to pick from in a Project, `'source'` when fixed to a Source, absent in the Word Bank. */
    scope?: { tree: ScopeTree; value: string } | 'source';
    onScopeChange?: (id: string) => void;
    known: KnownValue;
    /** The counts in the Scope, which ignore the pills and the search text. */
    knownCounts: Record<KnownValue, number>;
    onKnownChange: (value: KnownValue) => void;
    search: string;
    searchOpen: boolean;
    onSearchChange: (text: string) => void;
    onSearchOpenChange: (open: boolean) => void;
    pillCount: number;
    /** What the property menu offers, as in `FilterPills`. */
    addable: FilterProperty[];
    onAddFilter: (property: FilterProperty) => void;
    /** Shows Export CSV. */
    onExport?: () => void;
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
    search,
    searchOpen,
    onSearchChange,
    onSearchOpenChange,
    pillCount,
    addable,
    onAddFilter,
    onExport,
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
        onSearchOpenChange(false);
    };

    return (
        <div className={cn('flex flex-wrap items-center gap-2', className)}>
            {scope === undefined ? null : (
                <>
                    {scope === 'source' ? (
                        <span className="text-[13px] whitespace-nowrap text-muted">
                            {t('patterns.wordViewBar.scope')}{' '}
                            <b className="font-medium text-heading">
                                {t('patterns.wordViewBar.thisSource')}
                            </b>
                        </span>
                    ) : (
                        <ScopeMenu {...scope} onChange={id => onScopeChange?.(id)} />
                    )}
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
                        count: t('patterns.wordViewBar.count', { count: knownCounts[value] })
                    }))}
                value={known}
                onChange={onKnownChange}
            />
            {searchOpen ? (
                <SearchField
                    ref={focus}
                    aria-label={t('patterns.wordViewBar.search')}
                    className="ml-auto w-60"
                    lang={textLang(search)}
                    value={search}
                    onChange={event => onSearchChange(event.target.value)}
                    onKeyDown={event => {
                        if (event.key === 'Escape') {
                            // Escape closes the search only, not an open Side panel or dialog around it.
                            event.stopPropagation();
                            onSearchChange('');
                            close();
                        }
                    }}
                    // The field stays open while it holds text.
                    onBlur={event => {
                        if (event.target.value === '') {
                            onSearchOpenChange(false);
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
                        onSearchOpenChange(true);
                    }}
                >
                    <Search aria-hidden />
                </Button>
            )}
            <AddFilterMenu addable={addable} onAdd={onAddFilter} trigger={<Button size="sm" />}>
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
            {onExport === undefined ? null : (
                <Button size="sm" onClick={onExport}>
                    <Download aria-hidden />
                    {t('patterns.wordViewBar.export')}
                </Button>
            )}
        </div>
    );
}

function ScopeMenu({
    tree,
    value,
    onChange
}: {
    tree: ScopeTree;
    value: string;
    onChange: (id: string) => void;
}) {
    const { t } = useTranslation();
    const sources = [...tree.groups.flatMap(group => group.sources), ...tree.ungrouped];
    const current =
        tree.groups.find(group => group.id === value) ??
        sources.find(source => source.id === value);
    const words = (count: number) => (
        <Menu.Count>{t('patterns.wordViewBar.words', { count })}</Menu.Count>
    );
    const source = (item: ScopeSource, indent: boolean) => (
        <Menu.RadioItem key={item.id} value={item.id}>
            {indent ? <span className="w-4 shrink-0" /> : null}
            <span lang={item.lang}>{item.title}</span>
            {words(item.words)}
        </Menu.RadioItem>
    );

    return (
        <Menu.Root>
            <Menu.Trigger render={<Button size="sm" />}>
                <span className="text-muted">{t('patterns.wordViewBar.scope')}</span>
                {current === undefined ? (
                    t('patterns.wordViewBar.wholeProject')
                ) : (
                    <span lang={current.lang}>
                        {'name' in current ? current.name : current.title}
                    </span>
                )}
                <ChevronDown aria-hidden />
            </Menu.Trigger>
            <Menu.Popup aria-label={t('patterns.wordViewBar.scope')} className="w-[300px]">
                <Menu.RadioGroup value={value} onValueChange={(id: string) => onChange(id)}>
                    <Menu.RadioItem value={tree.id}>
                        {t('patterns.wordViewBar.wholeProject')}
                        {words(tree.words)}
                    </Menu.RadioItem>
                    {tree.groups.length + tree.ungrouped.length === 0 ? null : <Menu.Separator />}
                    {tree.groups.length === 0 ? null : (
                        <Menu.Group>
                            <Menu.GroupLabel>{t('patterns.wordViewBar.groups')}</Menu.GroupLabel>
                            {tree.groups.flatMap(group => [
                                <Menu.RadioItem key={group.id} value={group.id}>
                                    <span lang={group.lang}>{group.name}</span>
                                    <Menu.Count>
                                        {t('patterns.wordViewBar.sources', {
                                            count: group.sources.length
                                        })}
                                    </Menu.Count>
                                </Menu.RadioItem>,
                                ...group.sources.map(item => source(item, true))
                            ])}
                        </Menu.Group>
                    )}
                    {tree.ungrouped.length === 0 ? null : (
                        <Menu.Group>
                            <Menu.GroupLabel>{t('patterns.wordViewBar.ungrouped')}</Menu.GroupLabel>
                            {tree.ungrouped.map(item => source(item, false))}
                        </Menu.Group>
                    )}
                </Menu.RadioGroup>
            </Menu.Popup>
        </Menu.Root>
    );
}
