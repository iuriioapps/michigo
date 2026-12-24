import type { Query, QueryClient } from '@tanstack/react-query';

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

/** Reads every query on screen again, as after a write. */
export const refreshAll = (queryClient: QueryClient): Promise<void> =>
    queryClient.invalidateQueries({ predicate: query => !isStream(query) });
