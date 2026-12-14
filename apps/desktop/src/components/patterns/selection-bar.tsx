import { ChevronDown, Trash2 } from 'lucide-react';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import * as Menu from '@/components/ui/menu';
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

// The order the bar draws them in, whichever the view offers.
const kinds: SelectionActionKind[] = [
    'markKnown',
    'markUnknown',
    'removeFromList',
    'addToWordList',
    'addToNames',
    'addToStopwords',
    'addToCardQueue',
    'makeGlobal',
    'delete'
];

/** The bar offers an action when its callback is given. */
export interface SelectionBarProps {
    /** The selected words, or the whole result when `allMatching` is set. */
    count: number;
    allMatching?: boolean;
    onMarkKnown?: () => void;
    onMarkUnknown?: () => void;
    onRemoveFromList?: () => void;
    /** Offers Add to Word List: the popup its trigger opens, a `Menu.Popup` with the lists. */
    wordListMenu?: ReactNode;
    onAddToNames?: () => void;
    onAddToStopwords?: () => void;
    onAddToCardQueue?: () => void;
    /** Add to Card Queue: the words that would be added, drawn as a badge. */
    cardQueueToAdd?: number;
    onMakeGlobal?: () => void;
    onDelete?: () => void;
    /** Disables an action and says why, as Anki off does for the Card Queue. */
    disabledReasons?: Partial<Record<SelectionActionKind, string>>;
    /** An action is running: every action is disabled and a repeat is ignored. */
    pending?: boolean;
    /** Shows Clear selection. */
    onClearSelection?: () => void;
    className?: string;
}

/** What a bulk action reaches: the count and the actions the view offers. */
export function SelectionBar({
    count,
    allMatching = false,
    wordListMenu,
    cardQueueToAdd,
    disabledReasons = {},
    pending = false,
    onClearSelection,
    className,
    ...callbacks
}: SelectionBarProps) {
    const { t } = useTranslation();
    const reasonId = useId();
    const handlers: Partial<Record<SelectionActionKind, () => void>> = {
        markKnown: callbacks.onMarkKnown,
        markUnknown: callbacks.onMarkUnknown,
        removeFromList: callbacks.onRemoveFromList,
        addToNames: callbacks.onAddToNames,
        addToStopwords: callbacks.onAddToStopwords,
        addToCardQueue: callbacks.onAddToCardQueue,
        makeGlobal: callbacks.onMakeGlobal,
        delete: callbacks.onDelete
    };

    return (
        <div
            className={cn(
                'flex flex-wrap items-center gap-1 rounded-md border border-transparent bg-accent py-1 pr-1 pl-3',
                className
            )}
        >
            <span className="mr-2 font-semibold whitespace-nowrap text-accent">
                {t(
                    allMatching
                        ? 'patterns.selectionBar.allMatching'
                        : 'patterns.selectionBar.selected',
                    { count }
                )}
            </span>
            {kinds.map(kind => {
                const onClick = handlers[kind];
                const menu = kind === 'addToWordList';
                if (menu ? wordListMenu === undefined : onClick === undefined) {
                    return null;
                }
                const reason = disabledReasons[kind];
                const disabled = pending || reason !== undefined;
                const describedBy = reason === undefined ? undefined : `${reasonId}-${kind}`;
                // aria-disabled keeps the button focusable, so focus stays put and the reason is reachable.
                const buttonProps: ComponentProps<typeof Button> = {
                    'variant': kind === 'delete' ? 'quiet-danger' : 'quiet',
                    'size': 'sm',
                    'aria-disabled': disabled || undefined,
                    'aria-describedby': describedBy,
                    'onClick': disabled ? undefined : onClick
                };
                const content = (
                    <>
                        {kind === 'delete' ? <Trash2 aria-hidden /> : null}
                        {t(`patterns.selectionBar.actions.${kind}`)}
                        {menu ? <ChevronDown aria-hidden /> : null}
                        {kind !== 'addToCardQueue' || cardQueueToAdd === undefined ? null : (
                            <Badge>
                                <span aria-hidden>
                                    {t('patterns.selectionBar.count', { count: cardQueueToAdd })}
                                </span>
                                <span className="sr-only">
                                    {t('patterns.selectionBar.toAdd', { count: cardQueueToAdd })}
                                </span>
                            </Badge>
                        )}
                    </>
                );

                if (reason !== undefined) {
                    return (
                        <Tooltip.Root key={kind}>
                            <Tooltip.Trigger render={<Button {...buttonProps} />}>
                                {content}
                            </Tooltip.Trigger>
                            <span id={describedBy} className="sr-only">
                                {reason}
                            </span>
                            <Tooltip.Popup>{reason}</Tooltip.Popup>
                        </Tooltip.Root>
                    );
                }

                if (menu) {
                    return (
                        <Menu.Root
                            key={kind}
                            onOpenChange={(open, details) => {
                                if (open && pending) {
                                    details.cancel();
                                }
                            }}
                        >
                            <Menu.Trigger render={<Button {...buttonProps} />}>
                                {content}
                            </Menu.Trigger>
                            {wordListMenu}
                        </Menu.Root>
                    );
                }

                return (
                    <Button key={kind} {...buttonProps}>
                        {content}
                    </Button>
                );
            })}
            {onClearSelection === undefined ? null : (
                <Button variant="quiet" size="sm" className="ml-auto" onClick={onClearSelection}>
                    {t('patterns.selectionBar.clear')}
                </Button>
            )}
        </div>
    );
}
