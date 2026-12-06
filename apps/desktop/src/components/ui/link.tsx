import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const base = 'underline decoration-1 underline-offset-3 hover:decoration-2';

// `inherit` is for a toast, whose inverse surface fails contrast with the accent color.
const tones = {
    accent: 'text-accent',
    inherit: 'text-inherit'
} as const;

const sizes = {
    md: '',
    sm: 'text-[13px]'
} as const;

export type LinkTone = keyof typeof tones;
export type LinkSize = keyof typeof sizes;

export interface LinkOptions {
    tone?: LinkTone;
    size?: LinkSize;
}

/** The class string on its own, for a router `<Link>`. */
export function linkClasses({ tone = 'accent', size = 'md' }: LinkOptions = {}): string {
    return cn(base, tones[tone], sizes[size]);
}

/** A link in running text, to a page outside the app or a file. Router links take `linkClasses()`. */
export function TextLink({
    tone,
    size,
    className,
    children,
    ...props
}: ComponentProps<'a'> & LinkOptions) {
    return (
        <a className={cn(linkClasses({ tone, size }), className)} {...props}>
            {children}
        </a>
    );
}
