import { ChevronDown, Plus, X } from 'lucide-react';
import { type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import * as Menu from '@/components/ui/menu';
import * as Popover from '@/components/ui/popover';
import { textLang } from '@/lib/lang';
import { cn } from '@/lib/utils';

export type FilterProperty =
    | 'partOfSpeech'
    | 'wordList'
    | 'names'
    | 'likelyName'
    | 'kind'
    | 'jlpt'
    | 'frequency';

const groups = {
    word: ['partOfSpeech', 'wordList', 'names', 'likelyName', 'kind'],
    reference: ['jlpt', 'frequency']
} as const satisfies Record<string, FilterProperty[]>;

// One value at a time; every other value property takes several.
const single = new Set<FilterProperty>(['names', 'likelyName']);

export interface FilterValue {
    value: string;
    label: string;
    lang?: string;
    /** Words in the Scope that would match with this value, given everything else active. */
    count: number;
    checked: boolean;
    /** Draws a rule above the value, as before "No level". */
    separated?: boolean;
}

export interface RankRange {
    from: number | null;
    to: number | null;
    includeUnranked: boolean;
}

export type FilterPill = { open: boolean } & (
    | {
          property: Exclude<FilterProperty, 'frequency'>;
          values: FilterValue[];
          /** Says why there are no values yet. */
          state?: 'loading' | 'failed';
      }
    | { property: 'frequency'; range: RankRange }
);

export interface FilterPillsProps {
    pills: FilterPill[];
    /** What the property menu offers: the view's properties whose Reference data is installed, minus those with a pill. */
    addable: FilterProperty[];
    /** The sort and the default it returns to, when the sort is not the default. */
    sort?: { label: string; defaultLabel: string };
    onAdd: (property: FilterProperty) => void;
    onOpenChange: (property: FilterProperty, open: boolean) => void;
    /** The checked values of a pill, in the order of its values. */
    onValuesChange: (property: FilterProperty, values: string[]) => void;
    onRangeChange: (range: RankRange) => void;
    onRemove: (property: FilterProperty) => void;
    onResetSort: () => void;
    onClear: () => void;
    className?: string;
}

const pill =
    'inline-flex h-7 items-center rounded-md border text-sm text-heading has-data-popup-open:bg-border';
const valueButton =
    'inline-flex h-full cursor-pointer items-center gap-1 rounded-l-md pr-1 pl-3 font-medium whitespace-nowrap ' +
    'hover:bg-border focus-visible:-outline-offset-2 [&_svg]:size-3.5 [&_svg]:text-muted';
const removeButton =
    'inline-flex h-full w-6 cursor-pointer items-center justify-center rounded-r-md hover:bg-border ' +
    'focus-visible:-outline-offset-2 [&_svg]:size-3.5 [&_svg]:text-muted';

/** The active filters as pills, the "Add filter" pill, the sort pill and Clear filters. */
export function FilterPills({
    pills,
    addable,
    sort,
    onAdd,
    onOpenChange,
    onValuesChange,
    onRangeChange,
    onRemove,
    onResetSort,
    onClear,
    className
}: FilterPillsProps) {
    const { t } = useTranslation();

    return (
        <fieldset
            aria-label={t('patterns.filterPills.label')}
            className={cn('flex min-w-0 flex-wrap items-center gap-2', className)}
        >
            {pills.map(item => {
                const name = t(`patterns.filterPills.properties.${item.property}`);
                const open = (next: boolean) => onOpenChange(item.property, next);

                return (
                    <span key={item.property} className={cn(pill, 'border-base bg-muted')}>
                        {item.property === 'frequency' ? (
                            <RangePopover
                                name={name}
                                range={item.range}
                                open={item.open}
                                onOpenChange={open}
                                onChange={onRangeChange}
                            />
                        ) : (
                            <ValuesMenu
                                name={name}
                                single={single.has(item.property)}
                                values={item.values}
                                state={item.state}
                                open={item.open}
                                onOpenChange={open}
                                onChange={values => onValuesChange(item.property, values)}
                            />
                        )}
                        <button
                            type="button"
                            aria-label={t('patterns.filterPills.remove', { property: name })}
                            className={removeButton}
                            onClick={() => onRemove(item.property)}
                        >
                            <X aria-hidden />
                        </button>
                    </span>
                );
            })}
            <AddFilterMenu
                addable={addable}
                onAdd={onAdd}
                trigger={
                    // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- Base UI renders the menu trigger's children, the "Add filter" text, into it
                    <button
                        type="button"
                        className={cn(
                            pill,
                            'cursor-pointer gap-1 border-dashed border-strong pr-3 pl-2 text-muted hover:text-heading ' +
                                'disabled:cursor-not-allowed disabled:opacity-55 data-popup-open:bg-border data-popup-open:text-heading [&_svg]:size-3.5'
                        )}
                    />
                }
            >
                <Plus aria-hidden />
                {t('patterns.filterPills.add')}
            </AddFilterMenu>
            {sort === undefined ? null : (
                <span className={cn(pill, 'border-base bg-muted')}>
                    <span className="pr-1 pl-3 font-medium whitespace-nowrap">
                        <span className="font-normal text-muted">
                            {t('patterns.filterPills.sortedBy')}
                        </span>{' '}
                        {sort.label}
                    </span>
                    <button
                        type="button"
                        aria-label={t('patterns.filterPills.resetSort', {
                            sort: sort.defaultLabel
                        })}
                        className={removeButton}
                        onClick={onResetSort}
                    >
                        <X aria-hidden />
                    </button>
                </span>
            )}
            {pills.length === 0 ? null : (
                <Button variant="ghost" size="sm" className="ml-auto" onClick={onClear}>
                    {t('patterns.filterPills.clear')}
                </Button>
            )}
        </fieldset>
    );
}

export interface AddFilterMenuProps {
    addable: FilterProperty[];
    onAdd: (property: FilterProperty) => void;
    /** The element that opens the menu: the Filter button or the "Add filter" pill. */
    trigger: ReactElement;
    children: ReactNode;
}

/** The property menu, grouped as Word and Reference data, that the Filter button and "Add filter" share. */
export function AddFilterMenu({ addable, onAdd, trigger, children }: AddFilterMenuProps) {
    const { t } = useTranslation();
    const sections = (['word', 'reference'] as const)
        .map(group => ({
            group,
            properties: groups[group].filter(property => addable.includes(property))
        }))
        .filter(section => section.properties.length > 0);

    return (
        <Menu.Root>
            <Menu.Trigger render={trigger} disabled={addable.length === 0}>
                {children}
            </Menu.Trigger>
            <Menu.Popup aria-label={t('patterns.filterPills.add')} className="w-60">
                {sections.map((section, index) => (
                    <Menu.Group key={section.group}>
                        {index > 0 ? <Menu.Separator /> : null}
                        <Menu.GroupLabel>
                            {t(`patterns.filterPills.groups.${section.group}`)}
                        </Menu.GroupLabel>
                        {section.properties.map(property => (
                            <Menu.Item key={property} onClick={() => onAdd(property)}>
                                {t(`patterns.filterPills.properties.${property}`)}
                            </Menu.Item>
                        ))}
                    </Menu.Group>
                ))}
            </Menu.Popup>
        </Menu.Root>
    );
}

interface PopupState {
    name: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

function PillLabel({ name, children }: { name: string; children: ReactNode }) {
    const { t } = useTranslation();

    return (
        <>
            {/* Muted text on the open or hovered fill falls short of 4.5:1, so it darkens there. */}
            <span className="font-normal text-muted in-data-popup-open:text-body [button:hover>&]:text-body">
                {t('patterns.filterPills.property', { property: name })}
            </span>
            {/* One flex item, so the list keeps its own spacing. */}
            <span>{children}</span>
            <ChevronDown aria-hidden />
        </>
    );
}

function ValuesMenu({
    name,
    single: one,
    values,
    state,
    open,
    onOpenChange,
    onChange
}: PopupState & {
    single: boolean;
    values: FilterValue[];
    state?: 'loading' | 'failed';
    onChange: (values: string[]) => void;
}) {
    const { t, i18n } = useTranslation();
    const checked = values.filter(value => value.checked);
    const summary = new Intl.ListFormat(i18n.language, { type: 'unit', style: 'short' }).format(
        checked.map(value => value.label)
    );
    const items = values.flatMap(value => {
        const content = (
            <>
                <span lang={value.lang}>{value.label}</span>
                <Menu.Count>{t('patterns.filterPills.count', { count: value.count })}</Menu.Count>
            </>
        );

        return [
            value.separated ? <Menu.Separator key={`${value.value}-rule`} /> : null,
            one ? (
                <Menu.RadioItem key={value.value} value={value.value}>
                    {content}
                </Menu.RadioItem>
            ) : (
                <Menu.CheckboxItem
                    key={value.value}
                    checked={value.checked}
                    onCheckedChange={next =>
                        onChange(
                            values
                                .filter(other => (other === value ? next : other.checked))
                                .map(other => other.value)
                        )
                    }
                >
                    {content}
                </Menu.CheckboxItem>
            )
        ];
    });

    return (
        <Menu.Root open={open} onOpenChange={onOpenChange}>
            <Menu.Trigger className={valueButton}>
                <PillLabel name={name}>
                    <span lang={textLang(summary)}>{summary}</span>
                </PillLabel>
            </Menu.Trigger>
            <Menu.Popup aria-label={name} className="w-60">
                {values.length === 0 ? (
                    <Menu.Item disabled>
                        {t(`patterns.filterPills.noValues.${state ?? 'none'}`)}
                    </Menu.Item>
                ) : one ? (
                    <Menu.RadioGroup
                        value={checked[0]?.value ?? null}
                        onValueChange={(value: string) => onChange([value])}
                    >
                        {items}
                    </Menu.RadioGroup>
                ) : (
                    items
                )}
            </Menu.Popup>
        </Menu.Root>
    );
}

// Digits only, so a pasted "5,000" reads as 5000; an empty field is no bound.
function parseRank(text: string): number | null {
    const digits = text.replace(/\D/g, '');
    return digits === '' ? null : Number(digits);
}

function RangePopover({
    name,
    range,
    open,
    onOpenChange,
    onChange
}: PopupState & { range: RankRange; onChange: (range: RankRange) => void }) {
    const { t } = useTranslation();
    const { from, to } = range;
    let bounds = '';
    if (from !== null && to !== null) {
        bounds = t('patterns.filterPills.range', { from, to });
    } else if (from !== null) {
        bounds = t('patterns.filterPills.rangeFrom', { from });
    } else if (to !== null) {
        bounds = t('patterns.filterPills.rangeTo', { to });
    }
    let summary = bounds;
    if (range.includeUnranked) {
        summary =
            bounds === ''
                ? t('patterns.filterPills.unranked')
                : t('patterns.filterPills.withUnranked', { range: bounds });
    }

    return (
        <Popover.Root open={open} onOpenChange={onOpenChange}>
            <Popover.Trigger className={valueButton}>
                <PillLabel name={name}>{summary}</PillLabel>
            </Popover.Trigger>
            <Popover.Popup aria-label={name} className="w-70">
                <div className="flex gap-3">
                    <Field label={t('patterns.filterPills.from')} className="min-w-0 flex-1">
                        <Input
                            inputMode="numeric"
                            className="w-full"
                            value={range.from?.toString() ?? ''}
                            onValueChange={text => onChange({ ...range, from: parseRank(text) })}
                        />
                    </Field>
                    <Field label={t('patterns.filterPills.to')} className="min-w-0 flex-1">
                        <Input
                            inputMode="numeric"
                            className="w-full"
                            value={range.to?.toString() ?? ''}
                            onValueChange={text => onChange({ ...range, to: parseRank(text) })}
                        />
                    </Field>
                </div>
                <label className="inline-flex items-center gap-2 text-sm text-heading">
                    <Checkbox
                        checked={range.includeUnranked}
                        onCheckedChange={includeUnranked => onChange({ ...range, includeUnranked })}
                    />
                    {t('patterns.filterPills.includeUnranked')}
                </label>
                <span className="text-sm text-muted">{t('patterns.filterPills.ranksSource')}</span>
            </Popover.Popup>
        </Popover.Root>
    );
}
