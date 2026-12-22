import { useSyncExternalStore } from 'react';

// shortcut: a fixture store, until main reports the database, the system and background work.

/** What the start-up check found before the app can open. */
export type StartupState = 'ready' | 'inUse' | 'newer' | 'migrating' | 'newBuild';

/** Work that finishes in the background and tells the learner with a toast. */
export type BackgroundEvent =
    | 'sourceReload'
    | 'recount'
    | 'grammar'
    | 'referenceInstalled'
    | 'referenceUpdate';

export interface SystemState {
    startup: StartupState;
    /** False on a Linux system without a voice: the System voice row is not available. */
    systemVoice: boolean;
    /** False on a Linux system without a keyring: a key is stored only after a warning. */
    keyring: boolean;
    /** The last background event and its sequence number, so each one toasts once. */
    event?: { kind: BackgroundEvent; seq: number };
}

/** The numbers the background toasts show. */
export const recount = { done: 2, total: 28 };
export const migration = { percent: 40 };
export const newBuild = { doneMb: 120, totalMb: 384 };
export const backgroundDictionary = 'JMdict';

const initial: SystemState = { startup: 'ready', systemVoice: true, keyring: true };
let state = initial;
let seq = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

function emit() {
    listeners.forEach(listener => listener());
}

/** Changes the system the fixture screens show; tests set each state with it. */
export function setSystem(next: Partial<Omit<SystemState, 'event'>> | 'reset') {
    state = next === 'reset' ? initial : { ...state, ...next };
    emit();
}

/** Finishes a piece of background work, which the shell tells with a toast. */
export function emitBackground(kind: BackgroundEvent) {
    seq += 1;
    state = { ...state, event: { kind, seq } };
    emit();
}

export function useSystem(): SystemState {
    return useSyncExternalStore(subscribe, () => state);
}
