import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { type KeyboardEvent, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const modes = {
    // Pushes the content beside it, which keeps only its key columns.
    docked: 'flex-none self-stretch',
    // Floats over the page edge, so the reader text never reflows.
    over: 'absolute inset-y-0 right-0 z-10 shadow-lg'
} as const;

// One width per window size, in both modes.
const sizes = {
    narrow: 'w-90',
    default: 'w-100',
    wide: 'w-120',
    ultrawide: 'w-140'
} as const;

export interface SidePanelProps {
    'open': boolean;
    /** Called for Escape and the close button. */
    'onClose': () => void;
    'mode'?: keyof typeof modes;
    /** The window size class. */
    'size'?: keyof typeof sizes;
    'aria-label': string;
    /** Where focus goes on close, such as the open word when another word opened the panel. The opener by default. */
    'finalFocus'?: BaseDialog.Popup.Props['finalFocus'];
    /** Where focus goes on open, when the first control would trap keys, as a frame does. */
    'initialFocus'?: BaseDialog.Popup.Props['initialFocus'];
    /** For keys that act on what the panel shows, such as Up and Down for the next word. */
    'onKeyDown'?: (event: KeyboardEvent<HTMLElement>) => void;
    'className'?: string;
    'children': ReactNode;
}

/**
 * A panel at the right edge, such as the Word detail. A non-modal Base UI Dialog: focus moves
 * to the first control on open, and Escape closes it and returns focus to the opener, while the
 * page beside it stays usable. The close button comes last in the focus order and stays in view
 * while the panel scrolls.
 */
export function SidePanel({
    open,
    onClose,
    mode = 'docked',
    size = 'default',
    'aria-label': label,
    finalFocus,
    initialFocus,
    onKeyDown,
    className,
    children
}: SidePanelProps) {
    const { t } = useTranslation();
    const container = useRef<HTMLDivElement>(null);

    return (
        <BaseDialog.Root
            open={open}
            modal={false}
            // A click in the page opens another word; it does not close the panel.
            disablePointerDismissal
            onOpenChange={next => {
                if (!next) {
                    onClose();
                }
            }}
        >
            {/* The portal renders here, in the layout, instead of in <body>. */}
            <div
                ref={container}
                hidden={!open}
                className={cn(
                    'min-h-0 max-w-full overflow-auto border-l border-base bg-card',
                    modes[mode],
                    sizes[size],
                    className
                )}
            />
            <BaseDialog.Portal container={container}>
                <BaseDialog.Popup
                    aria-label={label}
                    finalFocus={finalFocus}
                    initialFocus={initialFocus}
                    onKeyDown={onKeyDown}
                    className="flex flex-col p-5 pr-14 outline-none"
                >
                    <div>{children}</div>
                    {/* Drawn first in the padding gutter, so it sticks to the top; it stays last in the DOM for focus. */}
                    <BaseDialog.Close
                        render={
                            <Button
                                variant="ghost"
                                icon={28}
                                className="sticky top-5 order-first -mr-9 -mb-7 self-end"
                            />
                        }
                        aria-label={t('patterns.sidePanel.close')}
                    >
                        <X aria-hidden />
                    </BaseDialog.Close>
                </BaseDialog.Popup>
            </BaseDialog.Portal>
        </BaseDialog.Root>
    );
}
