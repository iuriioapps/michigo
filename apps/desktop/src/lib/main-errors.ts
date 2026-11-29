import { errorLine } from '@michigo/log/renderer';
import { consumeEventIterator } from '@orpc/client';
import { useSyncExternalStore } from 'react';

import { rpc } from './rpc';

// The code of the last error main did not catch, until the learner dismisses it.
let current: string | undefined;
const listeners = new Set<() => void>();

function show(code: string | undefined): void {
    current = code;
    listeners.forEach(listener => {
        listener();
    });
}

/**
 * Listens to `app.errors` for as long as the window lives. It starts outside
 * React: main hands a kept code to the first listener only, and an effect that
 * StrictMode runs twice could drop it.
 */
export function followMainErrors(): () => Promise<void> {
    show(undefined);

    return consumeEventIterator(rpc.app.errors(), {
        onEvent: show,
        // Without the stream the page would miss every later main error, so the log keeps why.
        onError: error => {
            rpc.log.write(errorLine('app.errors.failed', error)).catch(() => undefined);
        }
    });
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

/** The code main reported, if any, and the function that dismisses it. */
export function useMainError(): [code: string | undefined, dismiss: () => void] {
    const code = useSyncExternalStore(subscribe, () => current);

    return [
        code,
        () => {
            show(undefined);
        }
    ];
}
