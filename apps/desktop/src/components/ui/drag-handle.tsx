import { GripVertical } from 'lucide-react';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

// The ghost button at 28 px, with the grab cursors that Button's base would override.
const handleClasses =
    'inline-flex size-7 shrink-0 cursor-grab items-center justify-center rounded-md text-muted ' +
    'transition-colors duration-fast ease-default hover:bg-muted hover:text-heading ' +
    'data-dragging:cursor-grabbing data-dragging:bg-muted data-dragging:text-heading';

/**
 * The grip that starts a drag. It needs an `aria-label` ("Reorder JMdict"). It is also the
 * trigger of the row menu with Move up and Move down, the keyboard alternative to a drag.
 * `data-dragging` marks the drag in flight.
 */
export function DragHandle({ className, type = 'button', ...props }: ComponentProps<'button'>) {
    return (
        // oxlint-disable-next-line react/button-has-type -- defaults to "button" above
        <button type={type} className={cn(handleClasses, className)} {...props}>
            <GripVertical aria-hidden />
        </button>
    );
}

/** The card that follows the pointer during a drag: the grip and the row's name. */
export function DragPreview({ className, children, ...props }: ComponentProps<'span'>) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-2 rounded-md border border-strong bg-card px-3 py-1.5 text-[13px] text-heading shadow-xl',
                className
            )}
            {...props}
        >
            <GripVertical aria-hidden />
            {children}
        </span>
    );
}
