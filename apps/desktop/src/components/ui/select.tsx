import { Select as BaseSelect } from '@base-ui/react/select';
import { Check, ChevronsUpDown } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { menuItemClasses, menuPopupClasses, selectCheckClasses } from './menu';

// The trigger looks like Input; its open state tints the surface.
const trigger =
    'inline-flex cursor-pointer items-center justify-between gap-2 rounded-md border border-input bg-card ' +
    'whitespace-nowrap text-heading transition-colors duration-fast ease-default hover:border-body ' +
    'focus-visible:outline-offset-[-1px] aria-invalid:border-error data-popup-open:bg-muted ' +
    'data-disabled:cursor-not-allowed data-disabled:bg-muted data-disabled:opacity-55';

// The minimum widths are the canvas's; a narrower trigger needs an arbitrary `min-w-[…]`,
// because a scale value such as `min-w-0` sorts before these and loses.
const sizes = {
    md: 'h-8 min-w-40 pr-2 pl-3',
    sm: 'h-7 min-w-30 pr-1.5 pl-2 text-[13px]'
} as const;

export type SelectSize = keyof typeof sizes;

export interface SelectItem<Value> {
    value: Value;
    label: ReactNode;
    disabled?: boolean;
}

export interface SelectProps<Value extends string | null> extends Omit<
    BaseSelect.Root.Props<Value>,
    'items' | 'multiple' | 'children'
> {
    'items': readonly SelectItem<Value>[];
    /** Names the open list, and the trigger too unless a `<Field>` label names it. */
    'aria-label': string;
    /** Shown in the trigger while no item is chosen. */
    'placeholder'?: ReactNode;
    'size'?: SelectSize;
    'className'?: string;
}

/** One choice from a list. Inside a `<Field>` the label and description link to the trigger. */
export function Select<Value extends string | null>({
    items,
    'aria-label': label,
    placeholder,
    size = 'md',
    className,
    ...props
}: SelectProps<Value>) {
    return (
        <BaseSelect.Root items={items} {...props}>
            <BaseSelect.Trigger aria-label={label} className={cn(trigger, sizes[size], className)}>
                <BaseSelect.Value
                    placeholder={placeholder}
                    className="truncate data-placeholder:text-muted"
                />
                <BaseSelect.Icon className="flex text-muted">
                    <ChevronsUpDown aria-hidden />
                </BaseSelect.Icon>
            </BaseSelect.Trigger>
            <BaseSelect.Portal>
                <BaseSelect.Positioner className="z-50" alignItemWithTrigger={false} sideOffset={4}>
                    <BaseSelect.Popup
                        aria-label={label}
                        // Grows to the longest label, as wide as the trigger at least.
                        className={cn(
                            menuPopupClasses,
                            'w-max max-w-(--available-width) min-w-[max(180px,var(--anchor-width))]'
                        )}
                    >
                        {items.map(item => (
                            <BaseSelect.Item
                                key={String(item.value)}
                                value={item.value}
                                disabled={item.disabled}
                                className={menuItemClasses}
                            >
                                <BaseSelect.ItemIndicator
                                    keepMounted
                                    className={selectCheckClasses}
                                >
                                    <Check aria-hidden />
                                </BaseSelect.ItemIndicator>
                                <BaseSelect.ItemText>{item.label}</BaseSelect.ItemText>
                            </BaseSelect.Item>
                        ))}
                    </BaseSelect.Popup>
                </BaseSelect.Positioner>
            </BaseSelect.Portal>
        </BaseSelect.Root>
    );
}
