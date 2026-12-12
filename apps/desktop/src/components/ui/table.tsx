import { createContext, use, type ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const pads = {
    default: 'px-3 py-2',
    compact: 'px-2 py-1'
} as const;

export type TableDensity = keyof typeof pads;

export const tableClasses = 'w-full border-collapse';

export function thClasses(density: TableDensity = 'default'): string {
    return cn(
        'border-b border-strong text-left text-xs font-medium whitespace-nowrap text-muted',
        pads[density]
    );
}

export function tdClasses(density: TableDensity = 'default'): string {
    return cn('border-b border-base align-middle', pads[density]);
}

/** Right-aligned digits of one width, for a count or a share. Goes on the header cell too. */
export const numericClasses = 'text-right whitespace-nowrap tabular-nums';

/** A header that stays at the top of its scroll box. */
export const stickyHeadClasses = 'sticky top-0 z-1 bg-card';

// `[&>td]:` outranks the cell's own utilities, so a row can restyle its cells.
// A row is selected by `aria-selected`; a drag sets `data-dragging` on the row in flight
// and `data-edge` on the row the drop line sits on.
const rowBase =
    'aria-selected:[&>td]:bg-accent data-dragging:[&>td]:opacity-45 ' +
    'data-[edge=top]:[&>td]:shadow-[inset_0_2px_0_var(--color-primary)] ' +
    'data-[edge=bottom]:[&>td]:shadow-[inset_0_-2px_0_var(--color-primary)]';

const rowVariants = {
    default: '',
    /** A heading row over the rows of one group, its cell spanning every column. */
    group: '[&>td]:bg-surface [&>td]:font-medium [&>td]:text-heading',
    /** The line where Coverage reaches the Coverage target. */
    cut: '[&>td]:border-b-2 [&>td]:border-primary',
    /** The note under the cut line. */
    gapnote: '[&>td]:border-b-0 [&>td]:py-1 [&>td]:text-xs [&>td]:font-medium [&>td]:text-accent'
} as const;

export type TableRowVariant = keyof typeof rowVariants;

/** The hover of a row that opens something on click; a selected row keeps its color. */
export const clickableRowClasses = 'cursor-pointer not-aria-selected:hover:[&>td]:bg-muted';

export function rowClasses(variant: TableRowVariant = 'default'): string {
    return cn(rowBase, rowVariants[variant]);
}

const Density = createContext<TableDensity>('default');

export interface TableProps extends ComponentProps<'table'> {
    /** Cells of 8 by 12 px, or 4 by 8 px in a dialog or a popover. */
    density?: TableDensity;
}

/**
 * A table for a short, bounded list. For a sticky header, wrap it in a scroll box and set
 * `sticky` on `TableHead`.
 */
export function Table({ density = 'default', className, ...props }: TableProps) {
    return (
        <Density value={density}>
            <table className={cn(tableClasses, className)} {...props} />
        </Density>
    );
}

export function TableHead({
    sticky,
    className,
    ...props
}: ComponentProps<'thead'> & { sticky?: boolean }) {
    return <thead className={cn(sticky ? stickyHeadClasses : '', className)} {...props} />;
}

export function TableBody(props: ComponentProps<'tbody'>) {
    return <tbody {...props} />;
}

/** A row. With `onClick` it shows the hover of a clickable row. */
export function TableRow({
    variant,
    className,
    ...props
}: ComponentProps<'tr'> & { variant?: TableRowVariant }) {
    return (
        <tr
            className={cn(
                rowClasses(variant),
                props.onClick === undefined ? '' : clickableRowClasses,
                className
            )}
            {...props}
        />
    );
}

export function TableHeaderCell({
    numeric,
    className,
    ...props
}: ComponentProps<'th'> & { numeric?: boolean }) {
    return (
        <th
            className={cn(thClasses(use(Density)), numeric ? numericClasses : '', className)}
            {...props}
        />
    );
}

export function TableCell({
    numeric,
    className,
    ...props
}: ComponentProps<'td'> & { numeric?: boolean }) {
    return (
        <td
            className={cn(tdClasses(use(Density)), numeric ? numericClasses : '', className)}
            {...props}
        />
    );
}
