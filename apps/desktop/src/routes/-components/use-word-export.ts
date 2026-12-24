import { useIsMutating, useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { orpc } from '@/lib/rpc';

/** Saves the words of a view as a CSV file, where the learner says. One export runs at a time. */
export function useWordExport() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const isExporting = useIsMutating({ mutationKey: orpc.words.export.key() }) > 0;
    const { mutate } = useMutation(
        orpc.words.export.mutationOptions({
            mutationKey: orpc.words.export.key(),
            // It changes nothing on screen.
            meta: { refresh: false },
            onSuccess: result => {
                if (result !== null) {
                    toasts.add({
                        title: t('wordView.exported', { count: result.count }),
                        type: 'success'
                    });
                }
            },
            onError: error => {
                const code = errorCode(error);

                toasts.add({
                    title:
                        code === 'words.export'
                            ? t('errors.words.export')
                            : t('errors.inline', { code }),
                    type: 'error'
                });
            }
        })
    );

    return { isExporting, exportWords: mutate };
}
