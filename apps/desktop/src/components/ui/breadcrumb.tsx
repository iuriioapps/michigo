import { ChevronRight } from 'lucide-react';
import { Children, type ComponentProps } from 'react';

import { cn, type AccessibleName } from '@/lib/utils';

// Styled from the nav, so a router `<Link>` child needs no class of its own.
const base =
    'text-[13px] text-muted [&_a]:transition-colors [&_a:hover]:text-heading ' +
    '[&_a:hover]:underline [&_a:hover]:underline-offset-3';

/**
 * The path to the current page: links, then the last level as plain text. It needs
 * an `aria-label`. Each child is one level; chevrons go between them.
 */
export function Breadcrumb({
    className,
    children,
    ...props
}: Omit<ComponentProps<'nav'>, 'aria-label' | 'aria-labelledby'> & AccessibleName) {
    return (
        <nav className={cn(base, className)} {...props}>
            <ol className="flex items-center gap-1">
                {Children.toArray(children).map((child, index) => (
                    // oxlint-disable-next-line react/no-array-index-key -- the levels are a fixed path, never reordered
                    <li key={index} className="flex items-center gap-1">
                        {index > 0 && <ChevronRight aria-hidden className="size-3.5 shrink-0" />}
                        {child}
                    </li>
                ))}
            </ol>
        </nav>
    );
}
