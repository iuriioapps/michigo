import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const base = 'rounded-lg border border-base bg-card';

// `flush` is for a list or table inside the card, which brings its own cell padding.
const paddings = {
    default: 'p-4',
    flush: 'overflow-hidden'
} as const;

export type CardPadding = keyof typeof paddings;

/** A flat surface that groups related content. Only what floats over the page has a shadow. */
export function Card({
    padding = 'default',
    className,
    ...props
}: ComponentProps<'div'> & { padding?: CardPadding }) {
    return <div className={cn(base, paddings[padding], className)} {...props} />;
}
