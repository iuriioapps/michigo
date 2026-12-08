import { useSyncExternalStore } from 'react';

/** Whether a media query matches the window now, kept current as the window resizes. */
export function useMediaQuery(query: string): boolean {
    return useSyncExternalStore(
        listener => {
            const list = window.matchMedia(query);

            list.addEventListener('change', listener);

            return () => {
                list.removeEventListener('change', listener);
            };
        },
        () => window.matchMedia(query).matches
    );
}
