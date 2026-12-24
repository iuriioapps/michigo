/**
 * Where the focus goes when a Side panel opens a word: to Known, which is the common action. The first
 * control can be the one that removes a Part of speech. True is the default of the panel.
 */
export const focusKnown = (): HTMLElement | true =>
    document.querySelector<HTMLElement>('[role="dialog"] [role="switch"]') ?? true;
