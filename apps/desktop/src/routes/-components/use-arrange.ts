import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { orpc } from '@/lib/rpc';

import { placeGroup, placeSource } from './arrange';

/**
 * Arranges the Sources tab of a Project. Each change shows at once, and they are saved in their order.
 * One that fails goes back when the lists are read again.
 */
export function useArrange(projectId: string) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const queryClient = useQueryClient();
    const input = { projectId };
    const sources = orpc.sources.list.queryKey({ input });
    const groups = orpc.groups.list.queryKey({ input });
    const options = {
        scope: { id: 'arrange' },
        onError: (error: Error) => {
            toasts.add({ title: t('errors.inline', { code: errorCode(error) }), type: 'error' });
        }
    };
    // The list has the change, and no count depends on it. The counts of a large Project take a while.
    const quiet = { meta: { refresh: false } };
    // A read that started before would bring the old order back.
    const stopReading = (queryKey: QueryKey) => queryClient.cancelQueries({ queryKey });

    const moveSource = useMutation(
        orpc.sources.move.mutationOptions({
            ...options,
            onMutate: async move => {
                await stopReading(sources);
                queryClient.setQueryData(sources, old => old && placeSource(old, move));
            }
        })
    );
    const moveGroup = useMutation(
        orpc.groups.move.mutationOptions({
            ...options,
            ...quiet,
            onMutate: async move => {
                await stopReading(groups);
                queryClient.setQueryData(groups, old => old && placeGroup(old, move));
            }
        })
    );
    const collapse = useMutation(
        orpc.groups.setCollapsed.mutationOptions({
            ...options,
            ...quiet,
            onMutate: async ({ id, collapsed }) => {
                await stopReading(groups);
                queryClient.setQueryData(groups, old =>
                    old?.map(group => (group.id === id ? { ...group, collapsed } : group))
                );
            }
        })
    );

    return {
        moveSource: moveSource.mutate,
        moveGroup: moveGroup.mutate,
        collapse: collapse.mutate
    };
}
