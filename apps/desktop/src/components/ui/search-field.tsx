import { Search } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { Kbd } from './kbd';

// The sidebar sets its field on the base color, a shade off its own surface in dark.
const surfaces = {
    card: 'bg-card',
    side: 'bg-base'
} as const;

export interface SearchFieldProps extends ComponentProps<'input'> {
    surface?: keyof typeof surfaces;
    /** The shortcut that focuses the field, drawn as a key on the trailing edge, e.g. ⌘K. */
    hint?: ReactNode;
}

/**
 * A field with a search glyph inside it. The input needs an `aria-label`.
 *
 * The wrapper carries the border and the focus outline, so the glyph and the hint sit within them.
 * `className` goes to the wrapper, the other props to the input.
 */
export function SearchField({ hint, surface = 'card', className, ...props }: SearchFieldProps) {
    return (
        <label
            className={cn(
                'flex h-8 items-center gap-2 rounded-md border border-input px-3 text-muted',
                surfaces[surface],
                'focus-within:outline-2 focus-within:outline-offset-[-1px] focus-within:outline-focus',
                className
            )}
        >
            <Search aria-hidden className="size-4 shrink-0" />
            <input
                className="min-w-0 flex-1 bg-transparent text-heading outline-none placeholder:text-muted"
                {...props}
            />
            {hint === undefined ? null : <Kbd>{hint}</Kbd>}
        </label>
    );
}
