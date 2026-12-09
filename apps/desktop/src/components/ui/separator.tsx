import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const orientations = {
    horizontal: 'h-px w-full bg-border',
    vertical: 'h-5 w-px shrink-0 bg-border-strong'
} as const;

export type SeparatorOrientation = keyof typeof orientations;

/** A rule between groups. Decorative: the groups it separates carry their own structure. */
export function Separator({
    orientation = 'horizontal',
    className,
    ...props
}: ComponentProps<'div'> & { orientation?: SeparatorOrientation }) {
    return <div aria-hidden className={cn(orientations[orientation], className)} {...props} />;
}
