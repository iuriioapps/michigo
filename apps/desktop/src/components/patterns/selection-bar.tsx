import { ChevronDown, Trash2 } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import * as Tooltip from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export type SelectionActionKind =
    | 'markKnown'
    | 'markUnknown'
    | 'removeFromList'
    | 'addToWordList'
    | 'addToNames'
    | 'addToStopwords'
    | 'addToCardQueue'
    | 'makeGlobal'
    | 'delete';

export interface SelectionAction {
    kind: SelectionActionKind;
    /** Disables the action and says why, as Anki off does for the Card Queue. */
    disabledReason?: string;
    /** Add to Card Queue: the words that would be added, drawn as a badge. */
    toAdd?: number;
}

export interface SelectionBarProps {
    /** The selected words, or the whole result when `allMatching` is set. */
    count: number;
    allMatching?: boolean;
    /** The actions this view offers, in order. */
    actions: SelectionAction[];
    onAction: (kind: SelectionActionKind) => void;
    /** Shows Clear selection. */
    onClearSelection?: () => void;
    className?: string;
}

// The quiet buttons of the canvas: heading text on the accent fill, the base fill on hover.
const bar =
    'flex flex-wrap items-center gap-1 rounded-md border border-transparent bg-accent py-1 pr-1 pl-3 ' +
    '[&_button]:text-heading [&_button:not([aria-disabled]):hover]:border-base ' +
    '[&_button:not([aria-disabled]):hover]:bg-base ' +
    '[&_button[data-danger]]:text-danger [&_button[data-danger]:hover]:bg-error';

/** What a bulk action reaches: the count and the actions the view offers. */
export function SelectionBar({
    count,
    allMatching = false,
    actions,
    onAction,
    onClearSelection,
    className
}: SelectionBarProps) {
    const { t } = useTranslation();
    const reasonId = useId();

    return (
        <div className={cn(bar, className)}>
            <span className="mr-2 font-semibold whitespace-nowrap text-accent">
                {t(
                    allMatching
                        ? 'patterns.selectionBar.allMatching'
                        : 'patterns.selectionBar.selected',
                    { count }
                )}
            </span>
            {actions.map(({ kind, disabledReason, toAdd }) => {
                const label = t(`patterns.selectionBar.actions.${kind}`);
                const content = (
                    <>
                        {kind === 'delete' ? <Trash2 aria-hidden /> : null}
                        {label}
                        {kind === 'addToWordList' ? <ChevronDown aria-hidden /> : null}
                        {toAdd === undefined ? null : (
                            <Badge>
                                <span aria-hidden>
                                    {t('patterns.selectionBar.count', { count: toAdd })}
                                </span>
                                <span className="sr-only">
                                    {t('patterns.selectionBar.toAdd', { count: toAdd })}
                                </span>
                            </Badge>
                        )}
                    </>
                );

                if (disabledReason !== undefined) {
                    return (
                        <Tooltip.Root key={kind}>
                            {/* aria-disabled keeps the button focusable, so its reason is reachable. */}
                            <Tooltip.Trigger
                                render={
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        aria-disabled
                                        aria-describedby={`${reasonId}-${kind}`}
                                    />
                                }
                            >
                                {content}
                            </Tooltip.Trigger>
                            <span id={`${reasonId}-${kind}`} className="sr-only">
                                {disabledReason}
                            </span>
                            <Tooltip.Popup>{disabledReason}</Tooltip.Popup>
                        </Tooltip.Root>
                    );
                }

                return (
                    <Button
                        key={kind}
                        variant="ghost"
                        size="sm"
                        data-danger={kind === 'delete' ? '' : undefined}
                        onClick={() => onAction(kind)}
                    >
                        {content}
                    </Button>
                );
            })}
            {onClearSelection === undefined ? null : (
                <Button variant="ghost" size="sm" className="ml-auto" onClick={onClearSelection}>
                    {t('patterns.selectionBar.clear')}
                </Button>
            )}
        </div>
    );
}
