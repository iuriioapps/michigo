import type { ComponentProps } from 'react';

import { cn, type AccessibleName } from '@/lib/utils';

/**
 * The class string of one item, for a router `<Link>`. The router sets
 * `aria-current="page"` on the current item, matching by prefix, so an item for an
 * index route needs `activeOptions={{ exact: true }}`. The first child is the label and
 * truncates; a `SectionNavCount` or a `Meta` after it keeps its width.
 */
export const sectionNavItemClasses =
    'flex h-8 items-center gap-2 rounded-md px-2.5 whitespace-nowrap text-muted ' +
    'transition-colors duration-fast ease-default hover:bg-muted hover:text-heading ' +
    'aria-[current=page]:bg-muted aria-[current=page]:font-medium aria-[current=page]:text-heading ' +
    '[&>:first-child]:min-w-0 [&>:first-child]:flex-1 [&>:first-child]:truncate [&>:not(:first-child)]:flex-none';

/**
 * A second level of links inside a page, such as the Settings sections. It uses a
 * muted fill for the current item, kept apart from the raised item of the app
 * sidebar. It needs an `aria-label`; the caller sets its width.
 */
export function SectionNav({
    className,
    ...props
}: Omit<ComponentProps<'nav'>, 'aria-label' | 'aria-labelledby'> & AccessibleName) {
    return <nav className={cn('flex flex-col gap-0.5', className)} {...props} />;
}

/** A label over a group of items. */
export function SectionNavLabel({ className, ...props }: ComponentProps<'span'>) {
    return (
        <span
            className={cn(
                'px-2.5 pt-3 pb-1 text-[12px] font-medium text-muted first:pt-0',
                className
            )}
            {...props}
        />
    );
}

/** The count after an item's label. */
export function SectionNavCount({ className, ...props }: ComponentProps<'span'>) {
    return (
        <span
            className={cn('text-[12px] font-normal text-muted tabular-nums', className)}
            {...props}
        />
    );
}
