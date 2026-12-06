import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const base =
    'inline-block min-w-4 rounded-full px-[5px] text-center text-[11px]/4 font-semibold tabular-nums ' +
    'in-disabled:bg-muted in-disabled:text-muted in-aria-disabled:bg-muted in-aria-disabled:text-muted';

const tones = {
    accent: 'bg-primary text-on-accent',
    muted: 'bg-muted text-heading'
} as const;

export type BadgeTone = keyof typeof tones;

/** A count in a pill, 16 px tall, in a button or a nav item. */
export function Badge({
    tone = 'accent',
    className,
    ...props
}: ComponentProps<'span'> & { tone?: BadgeTone }) {
    return <span className={cn(base, tones[tone], className)} {...props} />;
}
