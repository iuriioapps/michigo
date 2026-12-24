import { QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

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

    it('refreshes once, after the last of overlapping writes of one procedure', async () => {
        const queryClient = createQueryClient();
        let fetches = 0;

        new QueryObserver(queryClient, {
            queryKey: [['words', 'list'], { type: 'query' }],
            queryFn: () => ++fetches
        }).subscribe(() => undefined);
        await vi.waitFor(() => {
            expect(fetches).toBe(1);
        });

        const finish: (() => void)[] = [];
        const write = () =>
            queryClient
                .getMutationCache()
                .build(queryClient, {
                    mutationKey: [['words', 'setKnown'], { type: 'mutation' }],
                    mutationFn: () =>
                        new Promise<void>(resolve => {
                            finish.push(resolve);
                        })
                })
                .execute(undefined);

        // K on word A, then on word B before A has settled.
        const first = write();
        const second = write();
        await vi.waitFor(() => {
            expect(finish).toHaveLength(2);
        });

        finish[0]?.();
        await first;
        expect(fetches).toBe(1);

        finish[1]?.();
        await second;
        expect(fetches).toBe(2);
    });

    it('leaves the refresh to an ordered write that waits, also when that one needs none', async () => {
        const queryClient = createQueryClient();
        const queryFn = vi.fn<() => Promise<number>>().mockResolvedValue(1);
        const observer = new QueryObserver(queryClient, { queryKey: ['list'], queryFn });
        onTestFinished(observer.subscribe(() => undefined));
        await expect.poll(() => queryFn.mock.calls.length).toBe(1);
        const write = (name: string, done: Promise<unknown>, meta?: { refresh: boolean }) =>
            queryClient
                .getMutationCache()
                .build(queryClient, {
                    mutationKey: [name],
                    mutationFn: () => done,
                    scope: { id: 'order' },
                    meta
                })
                .execute(undefined);
        const second = Promise.withResolvers<undefined>();

        const first = write('move', Promise.resolve());
        const last = write('collapse', second.promise, { refresh: false });
        await first;
        expect(queryFn).toHaveBeenCalledOnce();
        second.resolve(undefined);
        await last;

        expect(queryFn).toHaveBeenCalledTimes(2);
        // Alone it needs none, unless it failed and its change on screen has to go.
        await write('collapse', Promise.resolve(), { refresh: false });
        expect(queryFn).toHaveBeenCalledTimes(2);
        await expect(
            write('collapse', Promise.reject(new Error('busy')), { refresh: false })
        ).rejects.toThrow('busy');
        expect(queryFn).toHaveBeenCalledTimes(3);
    });
});
