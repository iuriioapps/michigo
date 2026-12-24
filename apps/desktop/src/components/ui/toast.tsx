import { Progress } from '@base-ui/react/progress';
import { Toast as BaseToast } from '@base-ui/react/toast';
import { Check, CircleAlert, LoaderCircle, X } from 'lucide-react';
import { type ReactNode, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { linkClasses } from './link';

/**
 * What a toast carries beyond Base UI's own fields. `type` is the tone: `info` (the
 * default), `success`, `error`, or `loading` for work that ends on its own and shows
 * `progress` (0 to 100) that updates in place without a new announcement.
 */
export interface ToastData {
    progress?: number;
    /** The accessible name of the progress bar, such as "Recounting". */
    progressLabel?: string;
}

const icons: Record<string, ReactNode> = {
    success: <Check aria-hidden />,
    error: <CircleAlert aria-hidden />,
    loading: <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" />
};

export const createToastManager = BaseToast.createToastManager<ToastData>;
export const useToastManager = BaseToast.useToastManager<ToastData>;

function ToastItem({ toast }: { toast: BaseToast.Root.ToastObject<ToastData> }) {
    const { t } = useTranslation();
    const progress = toast.data?.progress;
    const root = useRef<HTMLDivElement>(null);

    return (
        <BaseToast.Root
            ref={root}
            toast={toast}
            className={
                'flex flex-col gap-2 rounded-md bg-inverse py-2 pr-2 pl-4 text-sm text-inverse shadow-lg ' +
                // A progress toast is a fixed width, so its bar does not jump as the text changes.
                'data-[type=loading]:w-90 data-[type=loading]:pt-2.5 data-[type=loading]:pb-3 ' +
                'transition duration-normal data-ending-style:translate-y-2 data-ending-style:opacity-0 ' +
                'data-starting-style:translate-y-2 data-starting-style:opacity-0'
            }
        >
            <div className="flex items-center gap-3">
                {icons[toast.type ?? 'info']}
                <div className="min-w-0 flex-1">
                    {/* A div, not Base UI's h2, which the base layer would size as a page heading. */}
                    <BaseToast.Title render={<div />} />
                    <BaseToast.Description />
                </div>
                {toast.actionProps === undefined ? null : (
                    <BaseToast.Action
                        className={linkClasses({ tone: 'inherit', size: 'sm' })}
                        // The button can go with its action. A mouse needs no focus, which holds the toast.
                        onClick={({ detail }) => {
                            if (detail === 0) {
                                root.current?.focus();
                            }
                        }}
                    />
                )}
                {toast.type === 'loading' ? null : (
                    <BaseToast.Close
                        aria-label={t('ui.toast.close')}
                        className={
                            'grid size-6 shrink-0 cursor-pointer place-items-center rounded-md ' +
                            'hover:bg-[color-mix(in_oklch,var(--color-fg-inverse)_16%,transparent)] [&_svg]:size-3.5'
                        }
                    >
                        <X aria-hidden />
                    </BaseToast.Close>
                )}
            </div>
            {progress === undefined ? null : (
                <Progress.Root
                    value={progress}
                    aria-label={toast.data?.progressLabel}
                    className="mr-2"
                >
                    <Progress.Track className="h-1 overflow-hidden rounded-[2px] bg-[color-mix(in_oklch,var(--color-fg-inverse)_24%,transparent)]">
                        <Progress.Indicator className="h-full rounded-[2px] bg-[var(--color-fg-inverse)] transition-[width] duration-normal" />
                    </Progress.Track>
                </Progress.Root>
            )}
        </BaseToast.Root>
    );
}

function ToastList() {
    const { toasts } = useToastManager();

    return toasts.map(toast => <ToastItem key={toast.id} toast={toast} />);
}

/**
 * The toast corner: a polite live region at the bottom right. Put it once near the root;
 * anything below adds toasts through `useToastManager()`, or outside React through a
 * manager from `createToastManager()` passed as `toastManager`.
 */
export function Toaster({
    children,
    toastManager
}: {
    children?: ReactNode;
    toastManager?: ReturnType<typeof createToastManager>;
}) {
    const { t } = useTranslation();

    return (
        <BaseToast.Provider toastManager={toastManager}>
            {children}
            <BaseToast.Portal>
                <BaseToast.Viewport
                    aria-label={t('ui.toast.region')}
                    className="fixed right-6 bottom-6 z-50 flex flex-col items-end gap-2"
                >
                    <ToastList />
                </BaseToast.Viewport>
            </BaseToast.Portal>
        </BaseToast.Provider>
    );
}
