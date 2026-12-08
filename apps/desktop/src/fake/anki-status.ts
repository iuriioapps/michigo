import { useSyncExternalStore } from 'react';

// shortcut: a fixture store, until the Anki feature reports the connection from main.

export type AnkiStatus = 'connected' | 'closed' | 'off' | 'old' | 'noProfile';

let current: AnkiStatus = 'connected';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

/** Changes the connection the fixture screens show; tests set each state with it. */
export function setAnkiStatus(status: AnkiStatus) {
    current = status;
    listeners.forEach(listener => listener());
}

export function useAnkiStatus(): AnkiStatus {
    return useSyncExternalStore(subscribe, () => current);
}

/** The card formats that have a deck and a note type; the Reading note is not set up yet. */
export const readyFormats: ReadonlySet<string> = new Set(['expression']);

/** Cards whose Audio Sources find nothing, for the result of Send. */
export const noAudioIds: ReadonlySet<string> = new Set(['kishi', 'tegami']);
