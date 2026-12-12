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
