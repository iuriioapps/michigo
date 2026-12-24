import type { StartupState } from '@michigo/core/schemas';
import { EventPublisher } from '@orpc/server';

export interface Startup {
    /** Records the state and sends it to every page that listens. */
    set(state: StartupState): void;
    /** Yields the state now, and then every later one. */
    subscribe(signal?: AbortSignal): AsyncGenerator<StartupState>;
    retry(): void;
}

export function createStartup(retry: () => void): Startup {
    const publisher = new EventPublisher<{ state: StartupState }>();
    let current: StartupState = { state: 'opening' };

    return {
        set(state) {
            current = state;
            publisher.publish('state', state);
        },
        async *subscribe(signal) {
            // Subscribed before the current state is handed out, so no state falls between.
            const states = publisher.subscribe('state', { signal });

            try {
                yield current;
                yield* states;
            } finally {
                await states.return(undefined);
            }
        },
        retry
    };
}
