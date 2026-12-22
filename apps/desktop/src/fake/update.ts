import { useSyncExternalStore } from 'react';

// shortcut: a fixture store, until the update check asks GitHub from main.

export type UpdateStatus = 'upToDate' | 'available' | 'failed';

/** The release the update check found, and where Download opens it. */
export const latestRelease = {
    version: '1.1.0',
    url: 'https://github.com/iuriioapps/michigo/releases/latest',
    installUrl: 'https://github.com/iuriioapps/michigo#install'
};

let current: UpdateStatus = 'upToDate';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

/** Changes what the update check found; tests set each state with it. */
export function setUpdateStatus(status: UpdateStatus) {
    current = status;
    listeners.forEach(listener => listener());
}

export function useUpdateStatus(): UpdateStatus {
    return useSyncExternalStore(subscribe, () => current);
}
