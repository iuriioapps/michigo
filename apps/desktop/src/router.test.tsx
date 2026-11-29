import { QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { createQueryClient } from './router';

describe('createQueryClient', () => {
    it('refreshes the queries on screen after a write, except streams, static data and an opted-out write', async () => {
        const queryClient = createQueryClient();
        const fetches = { query: 0, live: 0, static: 0 };

        // A subscribed observer is what a mounted screen holds, so its query is active.
        for (const type of ['query', 'live', 'static'] as const) {
            new QueryObserver(queryClient, {
                queryKey: [['words', 'list'], { type }],
                queryFn: () => ++fetches[type],
                ...(type === 'static' ? { staleTime: 'static' as const } : {})
            }).subscribe(() => undefined);
        }
        await vi.waitFor(() => {
            expect(fetches).toEqual({ query: 1, live: 1, static: 1 });
        });

        const write = (meta?: { refresh?: boolean }) =>
            queryClient
                .getMutationCache()
                .build(queryClient, { mutationFn: () => Promise.resolve(), meta })
                .execute(undefined);

        await write({ refresh: false });
        expect(fetches).toEqual({ query: 1, live: 1, static: 1 });

        // The write settles only after the refresh, so the count is final here.
        await write();
        expect(fetches).toEqual({ query: 2, live: 1, static: 1 });
    });
});
