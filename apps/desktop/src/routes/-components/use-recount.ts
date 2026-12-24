import type { RefreshStep } from '@michigo/core/schemas';
import {
    type Mutation,
    type QueryClient,
    partialMatchKey,
    useMutationState,
    useQueryClient
} from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { refreshAll } from '@/lib/refresh-all';
import { orpc, rpc } from '@/lib/rpc';

/** The page of a Source keeps its text for good, so a new reading takes it away. */
function forgetText(queryClient: QueryClient, { id }: RefreshStep): void {
    if (id !== undefined) {
        queryClient.removeQueries({ queryKey: orpc.sources.read.key({ input: { id } }) });
    }
}

/** Has main read one Source again if it is outdated. The old reading is better than none. */
export async function refreshSource(queryClient: QueryClient, sourceId: string): Promise<void> {
    try {
        for await (const step of await rpc.sources.refresh({
            id: sourceId,
            run: crypto.randomUUID()
        })) {
            forgetText(queryClient, step);
            if (step.id !== undefined && step.code === undefined) {
                // Its counts are also in the Project. The page itself waits only for what it shows.
                void refreshAll(queryClient);
            }
        }
    } catch {
        // Main logs it, and the page says if the Source itself cannot be read.
    }
}

/** Whether a write can add a Compound or a promoted word, or take one away. */
const changesUserWords = ({ options: { mutationKey }, state: { variables } }: Mutation) =>
    mutationKey !== undefined &&
    (partialMatchKey(mutationKey, orpc.words.make.key()) ||
        (partialMatchKey(mutationKey, orpc.words.change.key()) &&
            typeof variables === 'object' &&
            variables !== null &&
            'kind' in variables &&
            variables.kind === 'delete'));

/**
 * Has main read the outdated Sources of a Project again when it opens, with a toast that shows how far
 * it is. It stops when the learner cancels it or leaves the Project, and goes on at the next visit. A
 * word that the learner makes or deletes meanwhile starts it again.
 */
export function useRecount(projectId: string | undefined): void {
    const { t } = useTranslation();
    const { add, update, close } = useToastManager();
    const queryClient = useQueryClient();
    const changedAt = useMutationState({
        filters: { status: 'success', predicate: changesUserWords },
        select: ({ state }) => state.submittedAt
    }).at(-1);

    useEffect(() => {
        if (projectId === undefined) {
            return undefined;
        }
        const id = crypto.randomUUID();
        let toast: string | undefined;
        let failed = 0;
        let started = false;
        let stopped = false;

        // Main still ends the current Source, and its step comes before the end of the call.
        const stop = () => {
            stopped = true;
            if (toast !== undefined) {
                close(toast);
            }
            if (started) {
                rpc.sources.stopRefresh({ run: id }).catch(() => undefined);
            }
        };
        const run = async () => {
            for await (const step of await rpc.sources.refresh({ projectId, run: id })) {
                const { done, total, code } = step;

                if (stopped && !started) {
                    // Main may not have known the call yet when the learner left.
                    started = true;
                    stop();
                }
                started = true;
                failed += code === undefined ? 0 : 1;
                forgetText(queryClient, step);
                if (stopped) {
                    continue;
                }
                const data = {
                    progress: (done / total) * 100,
                    progressLabel: t('recount.label')
                };

                // The title stays, because a screen reader says each new one.
                if (toast === undefined) {
                    toast = add({
                        type: 'loading',
                        title: t('recount.title', { count: total }),
                        data,
                        actionProps: { children: t('recount.cancel'), onClick: stop }
                    });
                } else {
                    update(toast, { data });
                }
            }
        };
        const end = (code?: string) => {
            if (started) {
                void refreshAll(queryClient);
            }
            if (stopped || (!started && code === undefined)) {
                return;
            }
            const result = {
                type: code === undefined && failed === 0 ? 'success' : 'error',
                title:
                    code === undefined
                        ? failed === 0
                            ? t('recount.done')
                            : t('recount.failed', { count: failed })
                        : t('errors.inline', { code })
            };

            if (toast === undefined) {
                add(result);
            } else {
                update(toast, { ...result, timeout: 5000, data: {}, actionProps: undefined });
            }
        };

        run().then(
            () => {
                end();
            },
            (error: unknown) => {
                end(errorCode(error));
            }
        );

        return stop;
        // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new word outdates the Sources that have it.
    }, [changedAt, projectId, queryClient, add, update, close, t]);
}
