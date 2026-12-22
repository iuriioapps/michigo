import type { StartupState } from '@michigo/core/schemas';
import { errorLine } from '@michigo/log/renderer';
import { consumeEventIterator } from '@orpc/client';
import { useSyncExternalStore } from 'react';

import { errorCode } from './error-code';
import { rpc } from './rpc';

/** What the window shows of the start: a failed one stays on screen while main tries again. */
export type StartupView = StartupState & { readonly retrying?: boolean };

let current: StartupView = { state: 'opening' };
let streamLost = false;
let stop: () => Promise<void> = () => Promise.resolve();
const listeners = new Set<() => void>();

function set(state: StartupView): void {
    current = state;
    listeners.forEach(listener => {
        listener();
    });
}

function receive(next: StartupState): void {
    if (next.state !== 'opening') {
        set(next);
    } else if (current.state === 'failed') {
        set({ ...current, retrying: true });
    }
    // After `ready`, main opens the database again by itself and holds the calls meanwhile, so the
    // open page and what the learner typed on it stay.
}

function listen(): void {
    streamLost = false;

    stop = consumeEventIterator(rpc.app.startup(), {
        onEvent: receive,
        // Without the stream a page that is not open yet would wait for a start that it never hears of.
        onError: error => {
            // The open page still works without the stream, and each call reports its own failure.
            if (current.state !== 'ready') {
                streamLost = true;
                set({ state: 'failed', code: errorCode(error) });
            }
            rpc.log.write(errorLine('app.startup.failed', error)).catch(() => undefined);
        }
    });
}

/** Follows `app.startup` for as long as the window lives. It starts outside React, as `followMainErrors` does. */
export function followStartup(): () => Promise<void> {
    set({ state: 'opening' });

    listen();

    // A retry may have replaced the stream.
    return () => stop();
}

/** Asks main to open the database again, or listens again when the stream itself failed. */
export async function retryStartup(): Promise<void> {
    if (streamLost) {
        listen();
    } else {
        await rpc.app.retryStartup();
    }
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

/** Whether main has the database open, and why not. */
export function useStartup(): StartupView {
    return useSyncExternalStore(subscribe, () => current);
}
