import { useSyncExternalStore } from 'react';

import type { ReadingOptionsValues } from '@/components/patterns/reading-options';

/** The values a first start has, and what Reset returns to. */
export const readingDefaults: ReadingOptionsValues = {
    textSize: 1,
    font: 'mincho',
    lineSpacing: 'normal',
    colors: 'theme',
    customText: '#2a2e28',
    customBackground: '#e6eee3',
    highlightUnknown: true,
    jlptColors: false,
    lineNumbers: false
};

// shortcut: kept in memory for the window, until the settings feature stores them in main, as
// they must survive a restart.
let current = readingDefaults;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

/** Changes the shared options; tests call it to start from the defaults. */
export function setReadingOptions(change: Partial<ReadingOptionsValues>) {
    current = { ...current, ...change };
    listeners.forEach(listener => listener());
}

/** The Reading options the reader and Settings share, and the function that changes them. */
export function useReadingOptions(): [
    ReadingOptionsValues,
    (change: Partial<ReadingOptionsValues>) => void
] {
    return [useSyncExternalStore(subscribe, () => current), setReadingOptions];
}
