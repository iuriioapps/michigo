import type { WordAction } from '@michigo/core/schemas';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { orpc, rpc } from '@/lib/rpc';

const mutationKey = orpc.words.change.key();

/** Whether an action on many words runs, from any page. */
export const useIsWordActionPending = () => useIsMutating({ mutationKey }) > 0;

/**
 * Changes many words, with a toast that shows how far it is and then the result. It goes on when the
 * learner leaves the page. One action runs at a time in the whole window.
 */
export function useWordAction() {
    const { t } = useTranslation();
    const { add, update, close } = useToastManager();
    const queryClient = useQueryClient();
    const router = useRouter();
    const { mutate } = useMutation({
        mutationKey,
        // The recount goes by the last delete, so it must not be forgotten.
        gcTime: Infinity,
        mutationFn: async ({ kind, ids }: Omit<WordAction, 'run'>) => {
            const run = crypto.randomUUID();
            const title = t(`wordAction.running.${kind}`, { count: ids.length });
            const progressLabel = title;
            let done = 0;
            let isStopped = false;

            const stop = () => {
                isStopped = true;
                rpc.words.stopChange({ run }).catch(() => undefined);
            };
            const toast = add({
                type: 'loading',
                title,
                data: { progress: 0, progressLabel },
                // A delete has already taken the words, so it only ends.
                actionProps:
                    kind === 'delete'
                        ? undefined
                        : { children: t('wordAction.stop'), onClick: stop }
            });
            const end = (result: { type: string; title: string; description?: string }) => {
                update(toast, { ...result, timeout: 5000, data: {}, actionProps: undefined });
            };

            try {
                for await (const step of await rpc.words.change({ kind, ids, run })) {
                    if (isStopped && step.done === 0) {
                        // Main may not have known the action yet when the learner stopped it.
                        stop();
                    }
                    ({ done } = step);
                    update(toast, {
                        data: {
                            progress: step.total === 0 ? 100 : (done / step.total) * 100,
                            progressLabel
                        }
                    });
                }
                // Main counts the Sources of a delete, and the words of the others.
                const count = kind === 'delete' ? ids.length : done;

                if (count === 0) {
                    close(toast);
                } else {
                    end({ type: 'success', title: t(`wordAction.done.${kind}`, { count }) });
                }
            } catch (error) {
                end({
                    type: 'error',
                    title: t('errors.inline', { code: errorCode(error) }),
                    description:
                        done === 0 || kind === 'delete'
                            ? undefined
                            : t(`wordAction.done.${kind}`, { count: done })
                });
                throw error;
            } finally {
                if (kind === 'delete') {
                    // The page of a Source keeps its text for good, and deleted words are in it.
                    queryClient.removeQueries({ queryKey: orpc.sources.read.key() });
                    void router.invalidate();
                }
            }
        }
    });

    return mutate;
}
