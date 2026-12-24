import { errorLine } from '@michigo/log/renderer';
import {
    MutationCache,
    type Query,
    QueryClient,
    QueryClientProvider,
    hashKey
} from '@tanstack/react-query';
import { type RouterHistory, createHashHistory, createRouter } from '@tanstack/react-router';

import { RouteError, RouteNotFound, RoutePending } from './components/features/route-fallbacks';
import { rpc } from './lib/rpc';
import { routeTree } from './routeTree.gen';

/** What every route's `beforeLoad` and `loader` receive as `context`. */
export interface RouterContext {
    queryClient: QueryClient;
}

// oRPC keys are `[path, { type, input }]`. A live or streamed query is an open
// stream, and an invalidation would restart it.
function isStream(query: Query): boolean {
    const options: unknown = query.queryKey[1];

    return (
        typeof options === 'object' &&
        options !== null &&
        'type' in options &&
        (options.type === 'live' || options.type === 'streamed')
    );
}

export function createQueryClient(): QueryClient {
    const local = {
        // Calls go to main over a port, never the network, so Chromium's
        // offline flag must not pause them.
        networkMode: 'always'
    } as const;

    // Whether a write that left its refresh to a later one is waiting for it.
    let owed = false;
    const queryClient: QueryClient = new QueryClient({
        // Every write refreshes every query on screen, so no feature has to name
        // the screens it changes. Only active queries refetch, and the mutation
        // stays pending until they have.
        mutationCache: new MutationCache({
            onSettled: (_data, error, _variables, _result, mutation) => {
                const { mutationKey } = mutation.options;

                // While another write of the same procedure or an ordered one is on its way, a
                // refetch could return data from before it and undo its optimistic update. The last
                // one to settle refreshes. A settling write still counts as pending.
                const later =
                    queryClient.isMutating({
                        predicate: other =>
                            other !== mutation &&
                            (other.options.scope !== undefined ||
                                (mutationKey !== undefined &&
                                    hashKey(other.options.mutationKey ?? []) ===
                                        hashKey(mutationKey)))
                    }) > 0;
                const isQuiet = mutation.meta?.refresh === false && error === null;

                if (later) {
                    owed ||= !isQuiet;

                    return undefined;
                }
                if (isQuiet && !owed) {
                    return undefined;
                }
                owed = false;

                return queryClient.invalidateQueries({ predicate: query => !isStream(query) });
            }
        }),
        defaultOptions: {
            queries: {
                ...local,
                // A rejection is a deterministic handler error, so retrying only
                // delays showing it.
                retry: false,
                // Data changes only through main, and every write refreshes what
                // is on screen, so nothing refetches on its own.
                staleTime: Infinity,
                refetchOnWindowFocus: false,
                refetchOnReconnect: false
            },
            mutations: local
        }
    });

    return queryClient;
}

/** The app's router. `main.tsx` and the test harness both build it here, so they share every default. */
export function createAppRouter(
    queryClient: QueryClient,
    // Hash history, not browser history: production loads the renderer from a
    // file:// URL, where pushState paths do not resolve to anything.
    history: RouterHistory = createHashHistory()
) {
    return createRouter({
        routeTree,
        history,
        context: { queryClient },
        // The router lives as long as the window, so the cache outlives every route.
        Wrap: ({ children }) => (
            <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        ),
        // A preload runs the loader, which only warms the Query cache. Query
        // decides freshness, so the router keeps no cache of its own.
        defaultPreload: 'intent',
        defaultPreloadStaleTime: 0,
        // Near the 100 ms feedback budget; the defaults would show nothing for a second.
        defaultPendingMs: 100,
        defaultPendingMinMs: 200,
        defaultPendingComponent: RoutePending,
        defaultErrorComponent: RouteError,
        defaultNotFoundComponent: RouteNotFound,
        // The error screen shows only a code, so the log keeps what happened.
        defaultOnCatch: error => {
            rpc.log.write(errorLine('route.error', error)).catch(() => undefined);
        }
    });
}

declare module '@tanstack/react-query' {
    interface Register {
        // `refresh: false` skips the refresh after a write that changes nothing on screen.
        mutationMeta: { refresh?: boolean };
    }
}

declare module '@tanstack/react-router' {
    interface Register {
        router: ReturnType<typeof createAppRouter>;
    }

    // A preset that an entry point hands a word view, such as Show Gap words. History state keeps
    // view state out of the URL.
    interface HistoryState {
        known?: 'unknown' | 'gap' | 'known' | 'all';
        /** When the preset was asked for, so asking again from the same page is a new navigation. */
        presetAt?: number;
        /** The Project and Source a search started from, for This Project and This Source. */
        searchFrom?: { projectId?: string; sourceId?: string };
    }
}
