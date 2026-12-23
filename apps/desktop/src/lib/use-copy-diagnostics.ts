import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { useToastManager } from '@/components/ui/toast';

import { errorCode } from './error-code';
import { orpc } from './rpc';

/** The props of a "Copy diagnostics" button, in Settings, About and on the error screen. */
export function useCopyDiagnostics() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const copy = useMutation(
        orpc.app.copyDiagnostics.mutationOptions({
            meta: { refresh: false },
            onSuccess: () => {
                toasts.add({ title: t('settings.about.copied'), type: 'success' });
            },
            onError: error => {
                toasts.add({
                    title: t('errors.inline', { code: errorCode(error) }),
                    type: 'error'
                });
            }
        })
    );

    return {
        // aria-disabled keeps the focus on the button.
        'aria-disabled': copy.isPending || undefined,
        'aria-busy': copy.isPending || undefined,
        'onClick': () => {
            if (!copy.isPending) {
                copy.mutate(undefined);
            }
        }
    } as const;
}
