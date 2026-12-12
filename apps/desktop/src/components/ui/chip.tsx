import { X } from 'lucide-react';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const base =
    'inline-flex h-5 items-center gap-1 rounded-full border px-2 text-xs/4 font-medium whitespace-nowrap ' +
    'tabular-nums [&_svg]:size-3';

const tones = {
    default: 'border-strong text-body',
    selected: 'border-brand bg-accent text-accent',
    brand: 'border-transparent bg-accent text-accent',
    ok: 'border-transparent bg-success text-success',
    warn: 'border-transparent bg-warning text-warning',
    error: 'border-transparent bg-error text-error',
    dashed: 'border-dashed border-strong text-muted'
} as const;

export type ChipTone = keyof typeof tones;

/** A remove button needs its accessible name, from the catalog. */
type Removable =
    | { onRemove: () => void; removeLabel: string }
    | { onRemove?: never; removeLabel?: never };

export type ChipProps = ComponentProps<'span'> & { tone?: ChipTone } & Removable;

/** A label for an exception: a state or a kind that differs from the usual. Counts are Meta text. */
export function Chip({
    tone = 'default',
    onRemove,
    removeLabel,
    className,
    children,
    ...props
}: ChipProps) {
    return (
        <span className={cn(base, tones[tone], className)} {...props}>
            {children}
            {onRemove === undefined ? null : (
                <button
                    type="button"
                    aria-label={removeLabel}
                    onClick={onRemove}
                    // A 16 px look with a 24 px target: the pseudo-element widens the hit area.
                    className="relative -mr-1 grid size-4 cursor-pointer place-items-center rounded-full after:absolute after:-inset-1 hover:bg-brand"
                >
                    <X aria-hidden />
                </button>
            )}
        </span>
    );
}
