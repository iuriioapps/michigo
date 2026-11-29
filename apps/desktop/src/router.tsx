import { errorLine } from '@michigo/log/renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type RouterHistory, createHashHistory, createRouter } from '@tanstack/react-router';

import { RouteError, RouteNotFound, RoutePending } from './components/route-fallbacks';
import { rpc } from './lib/rpc';
import { routeTree } from './routeTree.gen';

/** What every route's `beforeLoad` and `loader` receive as `context`. */
export interface RouterContext {
    queryClient: QueryClient;
}

export function createQueryClient(): QueryClient {
    const local = {
        // Calls go to main over a port, never the network, so Chromium's
        // offline flag must not pause them.
        networkMode: 'always'
    } as const;

    return new QueryClient({
        defaultOptions: {
            queries: {
                ...local,
                // A rejection is a deterministic handler error, so retrying only
                // delays showing it.
                retry: false,
                // Data changes only through main, and every change invalidates
                // what it touched, so nothing refetches on its own.
                staleTime: Infinity,
                refetchOnWindowFocus: false,
                refetchOnReconnect: false
            },
            mutations: local
        }
    });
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

declare module '@tanstack/react-router' {
    interface Register {
        router: ReturnType<typeof createAppRouter>;
    }
}
