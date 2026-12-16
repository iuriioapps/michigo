import { useState } from 'react';

/**
 * Counts the times `open` turned true. A dialog keys its content with it, so each opening starts
 * fresh while a closing dialog keeps its content through the fade.
 */
export function useOpening(open: boolean): number {
    const [opening, setOpening] = useState(open ? 1 : 0);
    const [wasOpen, setWasOpen] = useState(open);

    if (open !== wasOpen) {
        setWasOpen(open);

        if (open) {
            setOpening(opening + 1);
        }
    }

    return opening;
}

/**
 * A key for a dialog body that has steps. It changes once the closing fade ends (pass `onClosed`
 * to the Dialog), so the next opening starts over and still fades in. A reopen before the fade
 * ends, which skips `onClosed`, changes it on that opening instead.
 */
export function useDialogRound(open: boolean): [round: number, onClosed: () => void] {
    const [round, setRound] = useState(0);
    // Whether the body of this round has been shown; a new round starts unused.
    const [used, setUsed] = useState(open);
    const [wasOpen, setWasOpen] = useState(open);

    if (open !== wasOpen) {
        setWasOpen(open);

        if (open) {
            if (used) {
                setRound(round + 1);
            }
            setUsed(true);
        }
    }

    return [
        round,
        () => {
            setRound(count => count + 1);
            setUsed(false);
        }
    ];
}
