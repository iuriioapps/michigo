import { type RefObject, useEffect, useEffectEvent } from 'react';

/** A handler that returns `false` leaves the key to the browser. */
export type Shortcuts = Partial<Record<string, (event: KeyboardEvent) => boolean | void>>;

/**
 * Names a key press as the shortcut maps write it: `Mod+k`, `Shift+ArrowRight`, `Space`.
 * shortcut: Ctrl counts as Mod on macOS too, until a shortcut needs Ctrl apart from ⌘ there.
 */
function shortcutOf(event: KeyboardEvent): string {
    const key =
        event.key === ' ' ? 'Space' : event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const mods = [
        event.metaKey || event.ctrlKey ? 'Mod' : '',
        event.altKey ? 'Alt' : '',
        event.shiftKey ? 'Shift' : ''
    ];

    return [...mods, key].filter(Boolean).join('+');
}

// A focused radio or checkbox keeps its own keys, such as Space and the arrows, but types no text.
function onToggle(target: EventTarget | null): boolean {
    return (
        target instanceof Element && target.matches('input[type="radio"], input[type="checkbox"]')
    );
}

function inTextField(target: EventTarget | null): boolean {
    return (
        target instanceof Element &&
        target.closest(
            'input, textarea, select, [contenteditable]:not([contenteditable="false"])'
        ) !== null
    );
}

// Menus, lists and modal dialogs handle their own keys, such as typeahead.
function inOwnKeys(target: EventTarget | null): boolean {
    return (
        target instanceof Element &&
        target.closest('[role="menu"], [role="listbox"], [aria-modal="true"]') !== null
    );
}

/**
 * The one keyboard hook of the renderer (ADR 0008). It listens on `target`, or on the
 * window without one, and ignores keys typed into a text field or an IME composition. On the
 * window it also ignores a key another handler took, and keys inside a menu, list or modal.
 */
export function useShortcut(shortcuts: Shortcuts, target?: RefObject<HTMLElement | null>): void {
    const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
        const global = target === undefined;

        if (
            event.isComposing ||
            (inTextField(event.target) &&
                !(onToggle(event.target) && (event.metaKey || event.ctrlKey))) ||
            (global && (event.defaultPrevented || inOwnKeys(event.target)))
        ) {
            return;
        }
        const run = shortcuts[shortcutOf(event)];

        if (run !== undefined && run(event) !== false) {
            event.preventDefault();
        }
    });

    useEffect(() => {
        // An unmounted target listens nowhere; the window would catch keys meant for others.
        const element: EventTarget | null = target === undefined ? window : target.current;
        const listener = (event: Event) => {
            if (event instanceof KeyboardEvent) {
                onKeyDown(event);
            }
        };

        element?.addEventListener('keydown', listener);

        return () => {
            element?.removeEventListener('keydown', listener);
        };
    }, [target]);
}
