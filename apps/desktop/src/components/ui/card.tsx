import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

// A card that is a link (a router `<Link className={cardClasses()}>`) darkens its edge on hover.
const base =
    'rounded-lg border border-base bg-card [a&]:transition-colors [a&]:duration-fast [a&]:hover:border-strong';

// `flush` is for a list or table inside the card, which brings its own cell padding.
const paddings = {
    default: 'p-4',
    // A Project card on the Projects grid.
    large: 'p-6',
    flush: 'overflow-hidden'
} as const;

export type CardPadding = keyof typeof paddings;

/** The class string on its own, for a router `<Link>`. */
export function cardClasses({ padding = 'default' }: { padding?: CardPadding } = {}): string {
    return cn(base, paddings[padding]);
}

/** A flat surface that groups related content. Only what floats over the page has a shadow. */
export function Card({
    padding,
    className,
    ...props
}: ComponentProps<'div'> & { padding?: CardPadding }) {
    return <div className={cn(cardClasses({ padding }), className)} {...props} />;
}
