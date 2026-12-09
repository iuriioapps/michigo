import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/** A key or a shortcut, drawn as a keycap. */
export function Kbd({ className, ...props }: ComponentProps<'kbd'>) {
    return (
        <kbd
            className={cn(
                'rounded-sm border border-b-2 border-strong bg-base px-1 font-mono text-[11px]/4 font-medium whitespace-nowrap text-muted',
                className
            )}
            {...props}
        />
    );
}
