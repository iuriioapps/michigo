import { type KeyboardEvent, useState } from 'react';
import { flushSync } from 'react-dom';

import { focusKnown } from '@/lib/focus-known';
import type { WordTableRow } from '@/components/patterns/word-table';

import { idOfWord, type useWordWindow } from './use-word-window';

/** The word in the panel beside a word table. */
interface OpenWord {
    /** Stays when a piece becomes a word, which has another id. */
    readonly key: string;
    readonly id: string;
    readonly text: string;
    /** Where its row stands, or stood when it left the view. The panel stays then. */
    readonly index: number;
    /** The view that `index` belongs to. */
    readonly view: string;
}

/** The arrow keys act inside these themselves. */
const ownArrows = 'input, textarea, [role="menu"], [aria-haspopup="menu"]';

/** Which word the panel shows, and the Up and Down keys that show the one above or below it. */
export function useOpenWord(
    view: string,
    {
        indexOf,
        getRow,
        isCurrent,
        total = 0
    }: Pick<ReturnType<typeof useWordWindow>, 'indexOf' | 'getRow' | 'isCurrent' | 'total'>
) {
    const [open, setOpen] = useState<OpenWord>();
    const [reveal, setReveal] = useState<{ index: number }>();
    const show = ({ id, spelling: text }: WordTableRow, index: number) => {
        const isFirst = open === undefined;

        // The focused control goes with its word, and a click on another word leaves the panel. So the
        // focus goes to Known of the new word. The panel does that itself when it opens.
        flushSync(() => {
            setOpen({ key: id, id, text, index, view });
        });
        if (!isFirst) {
            const target = focusKnown();

            (target === true
                ? document.querySelector<HTMLElement>('[role="dialog"] button')
                : target
            )?.focus();
        }
    };
    const at = open === undefined ? undefined : indexOf(open.id);

    if (open !== undefined && isCurrent) {
        // A view without the word starts from its first row.
        const index = at ?? (open.view === view ? open.index : 0);

        if (index !== open.index || view !== open.view) {
            setOpen({ ...open, index, view });
        }
    }

    return {
        open: open && {
            ...open,
            wordId: idOfWord(open.id),
            row: at === undefined ? undefined : getRow(at)
        },
        reveal,
        openWord: (id: string) => {
            const index = indexOf(id);
            const row = index === undefined ? undefined : getRow(index);

            if (index !== undefined && row !== undefined) {
                show(row, index);
            }
        },
        close: () => {
            setOpen(undefined);
        },
        onPromoted: (wordId: number) => {
            setOpen(current => current && { ...current, id: String(wordId) });
        },
        onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
            const { target, currentTarget: panel } = event;
            const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];

            if (
                open === undefined ||
                step === undefined ||
                event.defaultPrevented ||
                event.altKey ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey ||
                !(target instanceof Element) ||
                // A menu or a dialog of the panel is outside it on the page.
                !panel.contains(target) ||
                target.closest(ownArrows) !== null
            ) {
                return;
            }
            event.preventDefault();
            // The row below a word that left the view has moved up into its place.
            const next = at === undefined ? open.index + (step > 0 ? 0 : -1) : at + step;
            const index = Math.min(next, total - 1);

            if (index < 0) {
                return;
            }
            const row = getRow(index);

            // shortcut: after a long scroll the row is not read, so the first press only goes back to it.
            setReveal({ index });
            if (row !== undefined && row.id !== open.id) {
                show(row, index);
            }
        }
    };
}
