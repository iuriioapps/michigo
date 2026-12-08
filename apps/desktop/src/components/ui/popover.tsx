import { Popover as BasePopover } from '@base-ui/react/popover';

import { cn } from '@/lib/utils';

export const Root = BasePopover.Root;
export const Trigger = BasePopover.Trigger;
export const Close = BasePopover.Close;

/** A Base UI part's props with `className` as a plain string, the layout classes of a caller. */
export type Styled<P> = Omit<P, 'className'> & { className?: string };

/** The surface and the open and close transition that Popover, Tooltip and Menu share. */
export const floatingClasses =
    'rounded-lg border border-base bg-card shadow-lg outline-none origin-(--transform-origin) ' +
    'transition-[opacity,scale] duration-fast ease-default ' +
    'data-starting-style:scale-95 data-starting-style:opacity-0 ' +
    'data-ending-style:scale-95 data-ending-style:opacity-0';

const sizes = {
    default: 'gap-3 p-4',
    compact: 'gap-2 p-3',
    field: 'gap-2 p-2'
} as const;

// A 10 px square turned 45°, showing the two edges that face the anchor.
const arrow =
    'size-2.5 rotate-45 border-base bg-card ' +
    'data-[side=bottom]:-top-1.5 data-[side=bottom]:border-t data-[side=bottom]:border-l ' +
    'data-[side=top]:-bottom-1.5 data-[side=top]:border-r data-[side=top]:border-b ' +
    'data-[side=left]:-right-1.5 data-[side=left]:border-t data-[side=left]:border-r ' +
    'data-[side=right]:-left-1.5 data-[side=right]:border-b data-[side=right]:border-l';

export type PopoverSize = keyof typeof sizes;

export interface PopupProps
    extends
        Styled<BasePopover.Popup.Props>,
        Pick<BasePopover.Positioner.Props, 'side' | 'align' | 'sideOffset' | 'anchor'> {
    /** `compact` has the arrow, for a popover anchored to reader text; `field` wraps a lone field. */
    size?: PopoverSize;
}

/** The popup with its portal and positioner. It needs a name: `aria-label` or a heading. */
export function Popup({
    size = 'default',
    side = 'bottom',
    align = 'start',
    sideOffset = 8,
    anchor,
    className,
    children,
    ...props
}: PopupProps) {
    return (
        <BasePopover.Portal>
            {/* Above the page's own layers, such as a table's sticky header. */}
            <BasePopover.Positioner
                className="z-50"
                side={side}
                align={align}
                sideOffset={sideOffset}
                anchor={anchor}
            >
                <BasePopover.Popup
                    className={cn(floatingClasses, 'flex flex-col', sizes[size], className)}
                    {...props}
                >
                    {size === 'compact' ? <BasePopover.Arrow className={arrow} /> : null}
                    {children}
                </BasePopover.Popup>
            </BasePopover.Positioner>
        </BasePopover.Portal>
    );
}
