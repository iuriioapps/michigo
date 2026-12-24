declare global {
    interface Window {
        /** What `electron/preload.ts` exposes. */
        readonly michigo: { readonly getPathForFile: (file: File) => string };
    }
}

/** Where a file that the learner chose or dropped is on the disk, or an empty text when it is nowhere. */
export const pathOf = (file: File): string => window.michigo.getPathForFile(file);
