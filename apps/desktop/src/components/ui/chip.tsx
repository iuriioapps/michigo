import { X } from 'lucide-react';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const base =
    'inline-flex h-5 items-center gap-1 rounded-full border px-2 text-xs font-medium whitespace-nowrap ' +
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

export interface ChipProps extends ComponentProps<'span'> {
    tone?: ChipTone;
    /** Shows a remove button. */
    onRemove?: () => void;
    /** The accessible name of the remove button, from the catalog. */
    removeLabel?: string;
}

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
                    className="-mr-1 grid size-4 cursor-pointer place-items-center rounded-full hover:bg-base"
                >
                    <X aria-hidden />
                </button>
            )}
        </span>
    );
}
