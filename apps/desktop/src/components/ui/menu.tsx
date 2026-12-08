import { Menu as BaseMenu } from '@base-ui/react/menu';
import { Check, ChevronRight } from 'lucide-react';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

import { floatingClasses, type Styled } from './popover';

export const Root = BaseMenu.Root;
export const Trigger = BaseMenu.Trigger;
export const Group = BaseMenu.Group;
export const RadioGroup = BaseMenu.RadioGroup;
export const SubmenuRoot = BaseMenu.SubmenuRoot;

/** The list surface, for any popup that lists items (Menu, Select). */
export const menuPopupClasses = cn(
    floatingClasses,
    'flex max-h-(--available-height) min-w-[180px] flex-col overflow-y-auto p-1'
);

// The highlight follows both the pointer and the arrow keys; the ring shows for keys only.
const itemBase =
    'flex h-8 cursor-pointer items-center gap-2 rounded-sm px-2 select-none ' +
    'focus-visible:-outline-offset-2 data-highlighted:bg-muted ' +
    'data-disabled:cursor-not-allowed data-disabled:opacity-55';

const variants = {
    default: 'text-heading [&>svg]:text-muted',
    danger: 'text-danger'
} as const;

export type MenuItemVariant = keyof typeof variants;

/** One item row, for any list of items (Menu, Select). */
export const menuItemClasses = cn(itemBase, variants.default);

/** The check mark before a chosen item; it keeps its space while hidden. */
export const menuCheckClasses = 'text-accent data-unchecked:invisible';

/** The same check mark in a Select, whose indicator has no `data-unchecked`. */
export const selectCheckClasses = 'invisible text-accent in-data-selected:visible';

export interface PopupProps
    extends
        Styled<BaseMenu.Popup.Props>,
        Pick<BaseMenu.Positioner.Props, 'side' | 'align' | 'sideOffset'> {}

/** The menu list with its portal and positioner. It needs a name: `aria-label`. */
export function Popup({
    side = 'bottom',
    align = 'start',
    sideOffset = 4,
    className,
    ...props
}: PopupProps) {
    return (
        <BaseMenu.Portal>
            <BaseMenu.Positioner className="z-50" side={side} align={align} sideOffset={sideOffset}>
                <BaseMenu.Popup className={cn(menuPopupClasses, className)} {...props} />
            </BaseMenu.Positioner>
        </BaseMenu.Portal>
    );
}

/** An action. An icon goes before the text, `aria-hidden`. */
export function Item({
    variant = 'default',
    className,
    ...props
}: Styled<BaseMenu.Item.Props> & { variant?: MenuItemVariant }) {
    return <BaseMenu.Item className={cn(itemBase, variants[variant], className)} {...props} />;
}

/** The item that opens a `SubmenuRoot`'s own `Popup`; it stays lit while that popup is open. */
export function SubmenuTrigger({
    className,
    children,
    ...props
}: Styled<BaseMenu.SubmenuTrigger.Props>) {
    return (
        <BaseMenu.SubmenuTrigger
            className={cn(menuItemClasses, 'data-popup-open:bg-muted', className)}
            {...props}
        >
            {children}
            <ChevronRight aria-hidden className="ml-auto" />
        </BaseMenu.SubmenuTrigger>
    );
}

/** One choice of a `RadioGroup`, with the check mark. A pick closes the menu. */
export function RadioItem({
    closeOnClick = true,
    className,
    children,
    ...props
}: Styled<BaseMenu.RadioItem.Props>) {
    return (
        <BaseMenu.RadioItem
            closeOnClick={closeOnClick}
            className={cn(menuItemClasses, className)}
            {...props}
        >
            <BaseMenu.RadioItemIndicator keepMounted className={menuCheckClasses}>
                <Check aria-hidden />
            </BaseMenu.RadioItemIndicator>
            {children}
        </BaseMenu.RadioItem>
    );
}

/** A value of a multi-select. The menu stays open on a click, so several can be picked. */
export function CheckboxItem({
    className,
    children,
    ...props
}: Styled<BaseMenu.CheckboxItem.Props>) {
    return (
        <BaseMenu.CheckboxItem className={cn(menuItemClasses, className)} {...props}>
            <BaseMenu.CheckboxItemIndicator
                keepMounted
                className={
                    'grid size-4 place-content-center rounded-sm border border-input bg-card text-on-accent ' +
                    'data-checked:border-primary data-checked:bg-primary data-unchecked:*:invisible'
                }
            >
                <Check aria-hidden className="size-3 stroke-3" />
            </BaseMenu.CheckboxItemIndicator>
            {children}
        </BaseMenu.CheckboxItem>
    );
}

/** The label of a `Group`. */
export function GroupLabel({ className, ...props }: Styled<BaseMenu.GroupLabel.Props>) {
    return (
        <BaseMenu.GroupLabel
            className={cn('px-2 pt-2 pb-1 text-xs font-medium text-muted', className)}
            {...props}
        />
    );
}

export function Separator({
    className,
    ...props
}: Styled<ComponentProps<typeof BaseMenu.Separator>>) {
    return <BaseMenu.Separator className={cn('my-1 h-px bg-border', className)} {...props} />;
}

/** A count at the end of an item. */
export function Count({ className, ...props }: ComponentProps<'span'>) {
    return (
        <span
            className={cn('ml-auto pl-4 text-xs text-muted tabular-nums', className)}
            {...props}
        />
    );
}
