import type { ReactElement, ReactNode } from 'react';

import * as Tooltip from '@/components/ui/tooltip';

/**
 * Short text with an explanation: a tooltip shows it on hover and on keyboard focus, and a
 * screen reader reads it with the text, since the tooltip is visual only.
 */
export function Explained({
    trigger,
    explanation,
    children
}: {
    /** The element that shows the text, such as `<Meta />`. */
    trigger: ReactElement;
    explanation: string;
    children: ReactNode;
}) {
    return (
        <Tooltip.Root>
            <Tooltip.Trigger render={trigger} tabIndex={0}>
                {children}
                <span className="sr-only">: {explanation}</span>
            </Tooltip.Trigger>
            <Tooltip.Popup>{explanation}</Tooltip.Popup>
        </Tooltip.Root>
    );
}
