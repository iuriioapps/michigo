import { Progress } from '@base-ui/react/progress';
import { Toast as BaseToast } from '@base-ui/react/toast';
import { CircleAlert, CircleCheck, LoaderCircle, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from './button';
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
    success: <CircleCheck aria-hidden className="text-inherit" />,
    error: <CircleAlert aria-hidden />,
    loading: <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" />
};

export const createToastManager = BaseToast.createToastManager<ToastData>;
export const useToastManager = BaseToast.useToastManager<ToastData>;

function ToastItem({ toast }: { toast: BaseToast.Root.ToastObject<ToastData> }) {
    const { t } = useTranslation();
    const progress = toast.data?.progress;

    return (
        <BaseToast.Root
            toast={toast}
            className={
                'flex w-[360px] flex-col gap-2 rounded-md bg-inverse py-2 pr-2 pl-4 text-[13px] text-inverse shadow-lg ' +
                'transition duration-normal data-ending-style:translate-y-2 data-ending-style:opacity-0 ' +
                'data-starting-style:translate-y-2 data-starting-style:opacity-0'
            }
        >
            <div className="flex items-center gap-3">
                {icons[toast.type ?? 'info']}
                <div className="min-w-0 flex-1">
                    <BaseToast.Title className="font-semibold" />
                    <BaseToast.Description />
                </div>
                {toast.actionProps === undefined ? null : (
                    <BaseToast.Action className={linkClasses({ tone: 'inherit', size: 'sm' })} />
                )}
                {toast.type === 'loading' ? null : (
                    <BaseToast.Close
                        render={
                            <Button
                                variant="ghost"
                                icon={24}
                                className="text-inherit hover:bg-[color-mix(in_oklch,var(--color-fg-inverse)_16%,transparent)] hover:text-inherit"
                            />
                        }
                        aria-label={t('ui.toast.close')}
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
                    <Progress.Track className="h-1 overflow-hidden rounded-xs bg-[color-mix(in_oklch,var(--color-fg-inverse)_24%,transparent)]">
                        <Progress.Indicator className="h-full rounded-xs bg-[var(--color-fg-inverse)] transition-[width] duration-normal" />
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
                    className="fixed right-6 bottom-6 flex flex-col items-end gap-2"
                >
                    <ToastList />
                </BaseToast.Viewport>
            </BaseToast.Portal>
        </BaseToast.Provider>
    );
}
