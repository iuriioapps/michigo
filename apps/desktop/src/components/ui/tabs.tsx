import type { ComponentProps } from 'react';

import { cn, type AccessibleName } from '@/lib/utils';

/**
 * The class string of one tab, for a router `<Link>`. The router sets
 * `aria-current="page"` on the active link, which draws the selected tab. The router
 * matches by prefix, so a tab for an index route needs `activeOptions={{ exact: true }}`.
 */
// The ring sits inside the tab, since the scrolling row clips anything outside it, and the side
// padding keeps it off the label. A caller aligns the labels with its content 4 px further in.
export const tabClasses =
    'shrink-0 border-b-2 border-transparent px-1 py-3 whitespace-nowrap text-muted transition-colors ' +
    'duration-fast ease-default focus-visible:-outline-offset-2 ' +
    'hover:text-heading aria-[current=page]:border-primary aria-[current=page]:font-medium ' +
    'aria-[current=page]:text-heading';

/** A row of route links over a page. It needs an `aria-label`; each tab takes `tabClasses`. */
export function Tabs({
    className,
    ...props
}: Omit<ComponentProps<'nav'>, 'aria-label' | 'aria-labelledby'> & AccessibleName) {
    // Scrolls sideways when the window is too narrow for every tab. The rule is an inset shadow,
    // so the current tab's border covers it without reaching outside the scrolling row.
    return (
        <nav
            className={cn(
                'flex gap-6 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-border-base)]',
                className
            )}
            {...props}
        />
    );
}
