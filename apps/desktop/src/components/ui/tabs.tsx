import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * The class string of one tab, for a router `<Link>`. The router sets
 * `aria-current="page"` on the active link, which draws the selected tab.
 */
export const tabClasses =
    '-mb-px border-b-2 border-transparent py-3 text-muted transition-colors duration-fast ease-default ' +
    'hover:text-heading aria-[current=page]:border-primary aria-[current=page]:font-medium ' +
    'aria-[current=page]:text-heading';

/** A row of route links over a page. It needs an `aria-label`; each tab takes `tabClasses`. */
export function Tabs({ className, ...props }: ComponentProps<'nav'>) {
    return <nav className={cn('flex gap-6 border-b border-base', className)} {...props} />;
}
