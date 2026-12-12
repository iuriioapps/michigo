import { Upload } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils';

const base =
    'flex flex-col items-center gap-2 rounded-lg border border-dashed border-strong text-center';

// The drop zone keeps its own padding whatever the size. `over` draws files held over it,
// so no drag library is needed here.
const paddings = {
    view: 'px-6 py-10',
    compact: 'px-4 py-5',
    drop:
        'px-4 py-6 transition-colors duration-fast ease-default ' +
        'data-over:border-solid data-over:border-primary data-over:bg-accent data-over:text-accent'
} as const;

// In the drop zone the text takes the zone's color, so it turns accent with the border.
const headings = {
    view: 'font-semibold text-heading',
    compact: 'text-[13px] font-semibold text-heading',
    drop: 'text-[13px] font-semibold'
} as const;

const descriptions = {
    view: 'text-[13px] text-muted',
    compact: 'text-[13px] text-muted',
    drop: 'text-[13px]'
} as const;

export type EmptyStateSize = 'view' | 'compact';

export interface EmptyStateProps extends ComponentProps<'div'> {
    size?: EmptyStateSize;
    /** A drop zone for files, with an upload icon. */
    variant?: 'drop';
    /** Files are held over the drop zone. */
    over?: boolean;
    heading?: ReactNode;
    /** Draws the heading as an `<h2>` or `<h3>`, for an empty state that heads a section of the page. */
    headingLevel?: 2 | 3;
    description?: ReactNode;
    /** A button that resolves the empty state, such as "Clear filters". */
    action?: ReactNode;
}

/** What a view or a section shows when it has nothing to list, and the drop zone for files. */
export function EmptyState({
    size = 'view',
    variant,
    heading,
    headingLevel,
    description,
    action,
    over = false,
    className,
    ...props
}: EmptyStateProps) {
    const kind = variant ?? size;
    const Heading = headingLevel === undefined ? 'span' : headingLevel === 2 ? 'h2' : 'h3';

    return (
        <div
            data-over={over ? '' : undefined}
            className={cn(base, paddings[kind], className)}
            {...props}
        >
            {kind === 'drop' ? <Upload aria-hidden className="size-4" /> : null}
            {heading === undefined || heading === null ? null : (
                <Heading className={headings[kind]}>{heading}</Heading>
            )}
            {description === undefined || description === null ? null : (
                <span className={descriptions[kind]}>{description}</span>
            )}
            {action}
        </div>
    );
}
