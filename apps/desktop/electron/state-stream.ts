import { EventPublisher } from '@orpc/server';

export interface StateStream<State> {
    /** Records the state and sends it to every page that listens. */
    readonly set: (state: State) => void;
    /** Yields the state now, and then every later one. */
    readonly subscribe: (signal?: AbortSignal) => AsyncGenerator<State>;
}

/** A state of main that pages follow as an event iterator. */
export function createStateStream<State>(initial: State): StateStream<State> {
    const publisher = new EventPublisher<{ state: State }>();
    let current = initial;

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
        }
    };
}
