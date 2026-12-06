import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';

import { cn } from '@/lib/utils';

import { floatingClasses, type Styled } from './popover';

export const Provider = BaseTooltip.Provider;
export const Root = BaseTooltip.Root;

/**
 * The element the tooltip describes. Base UI keeps the tooltip visual only, so the
 * trigger's own name carries the same text. A disabled control cannot take focus, so it
 * sits inside a focusable wrapper that is the trigger, and the wrapper's
 * `aria-describedby` names the popup's `id` to read the reason out:
 * `<Tooltip.Trigger render={<span tabIndex={0} aria-describedby={id} />}><Button disabled>…`.
 */
export const Trigger = BaseTooltip.Trigger;

export interface PopupProps
    extends
        Styled<BaseTooltip.Popup.Props>,
        Pick<BaseTooltip.Positioner.Props, 'side' | 'align' | 'sideOffset'> {}

/** The tooltip text, with its portal and positioner. A shortcut goes after the text as a `<Kbd>`. */
export function Popup({ side = 'top', align, sideOffset = 8, className, ...props }: PopupProps) {
    return (
        <BaseTooltip.Portal>
            <BaseTooltip.Positioner side={side} align={align} sideOffset={sideOffset}>
                <BaseTooltip.Popup
                    className={cn(
                        floatingClasses,
                        'max-w-[280px] px-3 py-2 text-[13px]/[1.45] text-body [&_kbd]:ml-1.5',
                        className
                    )}
                    {...props}
                />
            </BaseTooltip.Positioner>
        </BaseTooltip.Portal>
    );
}
