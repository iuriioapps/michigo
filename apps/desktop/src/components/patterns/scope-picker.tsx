import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import * as Menu from '@/components/ui/menu';

export interface ScopeSource {
    id: string;
    title: string;
    lang?: string;
    /** What the view counts in this Source: words, Grammar Patterns. */
    count: number;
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
    count: number;
    groups: ScopeGroup[];
    ungrouped: ScopeSource[];
}

export interface ScopePickerProps {
    /** A tree to pick from in a Project, or `'source'` when the view is fixed to one Source. */
    scope: { tree: ScopeTree; value: string } | 'source';
    onScopeChange?: (id: string) => void;
    /** The count after the Project and each Source, in the view's own words ("4,812 words"). */
    formatCount: (count: number) => string;
}

/**
 * The Scope of a word view or a Grammar tab: the whole Project, a group or one Source.
 * The button carries its muted "Scope" label, as the word views draw it.
 */
export function ScopePicker({ scope, onScopeChange, formatCount }: ScopePickerProps) {
    const { t } = useTranslation();

    if (scope === 'source') {
        return (
            <span className="text-[13px] whitespace-nowrap text-muted">
                {t('patterns.scopePicker.scope')}{' '}
                <b className="font-medium text-heading">{t('patterns.scopePicker.thisSource')}</b>
            </span>
        );
    }

    const { tree, value } = scope;
    const sources = [...tree.groups.flatMap(group => group.sources), ...tree.ungrouped];
    const current =
        tree.groups.find(group => group.id === value) ??
        sources.find(source => source.id === value);
    const source = (item: ScopeSource, indent: boolean) => (
        <Menu.RadioItem key={item.id} value={item.id}>
            {indent ? <span className="w-4 shrink-0" /> : null}
            <span lang={item.lang}>{item.title}</span>
            <Menu.Count>{formatCount(item.count)}</Menu.Count>
        </Menu.RadioItem>
    );

    return (
        <Menu.Root>
            <Menu.Trigger render={<Button size="sm" />}>
                <span className="text-muted">{t('patterns.scopePicker.scope')}</span>
                {current === undefined ? (
                    t('patterns.scopePicker.wholeProject')
                ) : (
                    <span lang={current.lang}>
                        {'name' in current ? current.name : current.title}
                    </span>
                )}
                <ChevronDown aria-hidden />
            </Menu.Trigger>
            <Menu.Popup aria-label={t('patterns.scopePicker.scope')} className="w-[300px]">
                <Menu.RadioGroup value={value} onValueChange={(id: string) => onScopeChange?.(id)}>
                    <Menu.RadioItem value={tree.id}>
                        {t('patterns.scopePicker.wholeProject')}
                        <Menu.Count>{formatCount(tree.count)}</Menu.Count>
                    </Menu.RadioItem>
                    {tree.groups.length + tree.ungrouped.length === 0 ? null : <Menu.Separator />}
                    {tree.groups.length === 0 ? null : (
                        <Menu.Group>
                            <Menu.GroupLabel>{t('patterns.scopePicker.groups')}</Menu.GroupLabel>
                            {tree.groups.flatMap(group => [
                                <Menu.RadioItem key={group.id} value={group.id}>
                                    <span lang={group.lang}>{group.name}</span>
                                    <Menu.Count>
                                        {t('patterns.scopePicker.sources', {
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
                            <Menu.GroupLabel>{t('patterns.scopePicker.ungrouped')}</Menu.GroupLabel>
                            {tree.ungrouped.map(item => source(item, false))}
                        </Menu.Group>
                    )}
                </Menu.RadioGroup>
            </Menu.Popup>
        </Menu.Root>
    );
}
