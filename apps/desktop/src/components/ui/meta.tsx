import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const base =
    'items-center gap-1 text-[13px]/5 whitespace-nowrap tabular-nums [&_svg]:size-3 [&_svg]:shrink-0';

const tones = {
    default: 'inline-flex text-muted',
    // Inline, not flex, so okurigana stays attached to its reading.
    jp: 'inline text-[15px] text-body',
    current:
        'inline text-[15px] font-semibold text-accent underline decoration-2 underline-offset-4'
} as const;

export type MetaTone = keyof typeof tones;

/** A count, a kind or a reading beside the thing it describes. Japanese tones set `lang="ja"`. */
export function Meta({
    tone = 'default',
    className,
    ...props
}: ComponentProps<'span'> & { tone?: MetaTone }) {
    return (
        <span
            lang={tone === 'default' ? undefined : 'ja'}
            className={cn(base, tones[tone], className)}
            {...props}
        />
    );
}
