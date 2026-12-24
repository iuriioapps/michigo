import { AlertDialog as BaseAlertDialog } from '@base-ui/react/alert-dialog';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { LoaderCircle, X } from 'lucide-react';
import { useRef, type ComponentProps, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { Button } from './button';

const backdrop =
    'fixed inset-0 z-50 bg-scrim transition-opacity duration-normal data-ending-style:opacity-0 data-starting-style:opacity-0';

// The popup takes focus when the control just pressed is gone. Its ring shows for keyboard focus
// only, so a keyboard user keeps their place between the steps of a dialog.
const popup =
    'outline-none focus-visible:outline-2 focus-visible:outline-focus fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100vh-3rem)] max-w-[calc(100vw-3rem)] -translate-1/2 flex-col gap-4 ' +
    'overflow-auto rounded-xl border border-base bg-card p-6 text-body shadow-xl transition duration-normal ' +
    'data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0';

const widths = {
    sm: 'w-100',
    md: 'w-130',
    lg: 'w-175'
} as const;

export type DialogWidth = keyof typeof widths;

export interface DialogProps {
    open: boolean;
    /** Called for every exit route: Escape, a click on the scrim, the close button or a Cancel button. */
    onClose: () => void;
    title: ReactNode;
    width?: DialogWidth;
    /** The accessible name of the close button in the header. Without it, the header has none. */
    closeLabel?: string;
    /** False keeps a click on the scrim from closing it, as during a blocking run. */
    dismissible?: boolean;
    /** Called once the closing fade ends, where a dialog with steps can start over unseen. */
    onClosed?: () => void;
    /** Where focus goes on close, when the control that opened it may be gone. */
    finalFocus?: BaseDialog.Popup.Props['finalFocus'];
    children: ReactNode;
}

/** A modal over the scrim, with its title in the header and the actions last. */
export function Dialog({
    open,
    onClose,
    title,
    width = 'sm',
    closeLabel,
    dismissible = true,
    onClosed,
    finalFocus,
    children
}: DialogProps) {
    return (
        <BaseDialog.Root
            open={open}
            disablePointerDismissal={!dismissible}
            onOpenChangeComplete={opened => {
                if (!opened) {
                    onClosed?.();
                }
            }}
            onOpenChange={next => {
                if (!next) {
                    onClose();
                }
            }}
        >
            <BaseDialog.Portal>
                <BaseDialog.Backdrop className={backdrop} />
                {/* Base UI sets no aria-modal; page shortcuts read it to leave the dialog's keys alone. */}
                <BaseDialog.Popup
                    aria-modal="true"
                    finalFocus={finalFocus}
                    className={cn(popup, widths[width])}
                >
                    <div className="flex items-start gap-2">
                        <BaseDialog.Title className="min-w-0 flex-1">{title}</BaseDialog.Title>
                        {closeLabel === undefined ? null : (
                            <BaseDialog.Close
                                render={
                                    <Button variant="ghost" icon={28} className="-mt-1 -mr-2" />
                                }
                                aria-label={closeLabel}
                            >
                                <X aria-hidden />
                            </BaseDialog.Close>
                        )}
                    </div>
                    {children}
                </BaseDialog.Popup>
            </BaseDialog.Portal>
        </BaseDialog.Root>
    );
}

/** The row of actions at the end of a dialog, the primary one last. A `ml-auto` child sits at the start. */
export function DialogActions({ className, ...props }: ComponentProps<'div'>) {
    return <div className={cn('flex flex-wrap justify-end gap-2', className)} {...props} />;
}

export interface ConfirmDialogProps {
    open: boolean;
    onClose: () => void;
    title: ReactNode;
    /** What happens, in one or two sentences, plus an optional checkbox or Banner. */
    children: ReactNode;
    /** `danger` for an action that deletes or replaces data. */
    tone?: 'primary' | 'danger';
    confirmLabel: string;
    onConfirm: () => void;
    cancelLabel: string;
    /** More actions, placed between Cancel and the confirm action. */
    actions?: ReactNode;
    /** While the action runs: Cancel is disabled and a repeat is ignored. */
    pending?: boolean;
    /** The confirm label while pending, such as "Deleting". */
    pendingLabel?: string;
    /** The confirm action cannot run, and the text says why. */
    disabled?: boolean;
    /** Where focus goes on close, when the opener is gone, as after a delete. The opener by default. */
    finalFocus?: BaseAlertDialog.Popup.Props['finalFocus'];
}

/** A question before an action that is hard to undo. Focus starts on Cancel, even when the text holds a control. */
export function ConfirmDialog({
    open,
    onClose,
    title,
    children,
    tone = 'primary',
    confirmLabel,
    onConfirm,
    cancelLabel,
    actions,
    pending = false,
    pendingLabel,
    disabled = false,
    finalFocus
}: ConfirmDialogProps) {
    const cancel = useRef<HTMLButtonElement>(null);

    return (
        <BaseAlertDialog.Root
            open={open}
            onOpenChange={next => {
                if (!next && !pending) {
                    onClose();
                }
            }}
        >
            <BaseAlertDialog.Portal>
                <BaseAlertDialog.Backdrop className={backdrop} />
                <BaseAlertDialog.Popup
                    aria-modal="true"
                    initialFocus={cancel}
                    finalFocus={finalFocus}
                    className={cn(popup, widths.sm)}
                >
                    <BaseAlertDialog.Title>{title}</BaseAlertDialog.Title>
                    <BaseAlertDialog.Description
                        render={<div />}
                        className="flex flex-col gap-4 text-sm"
                    >
                        {children}
                    </BaseAlertDialog.Description>
                    <DialogActions>
                        <BaseAlertDialog.Close ref={cancel} render={<Button />} disabled={pending}>
                            {cancelLabel}
                        </BaseAlertDialog.Close>
                        {actions}
                        <Button
                            variant={tone}
                            disabled={disabled}
                            aria-disabled={pending || undefined}
                            aria-busy={pending || undefined}
                            onClick={() => {
                                // Also while it fades out, where the second click of a double click lands.
                                if (!pending && open) {
                                    onConfirm();
                                }
                            }}
                        >
                            {pending ? (
                                <>
                                    <LoaderCircle
                                        aria-hidden
                                        className="animate-spin motion-reduce:animate-none"
                                    />
                                    {pendingLabel ?? confirmLabel}
                                </>
                            ) : (
                                confirmLabel
                            )}
                        </Button>
                    </DialogActions>
                </BaseAlertDialog.Popup>
            </BaseAlertDialog.Portal>
        </BaseAlertDialog.Root>
    );
}
