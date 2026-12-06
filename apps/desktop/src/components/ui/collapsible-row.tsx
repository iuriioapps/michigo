import { Collapsible } from '@base-ui/react/collapsible';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { buttonClasses } from './button';

export interface CollapsibleRowProps extends Collapsible.Root.Props {
    /** The accessible name of the chevron button, such as the row's title. */
    label: string;
    /** The row beside the chevron: a title and a count. */
    summary: ReactNode;
}

/** A row that shows or hides the content under it, such as a group of Sources. */
export function CollapsibleRow({ label, summary, children, ...props }: CollapsibleRowProps) {
    return (
        <Collapsible.Root {...props}>
            <div className="flex items-center gap-1">
                <Collapsible.Trigger
                    aria-label={label}
                    className={buttonClasses({ variant: 'ghost', icon: 28 })}
                >
                    <ChevronRight
                        aria-hidden
                        className="transition-transform duration-fast ease-default in-data-panel-open:rotate-90"
                    />
                </Collapsible.Trigger>
                {summary}
            </div>
            <Collapsible.Panel>{children}</Collapsible.Panel>
        </Collapsible.Root>
    );
}
