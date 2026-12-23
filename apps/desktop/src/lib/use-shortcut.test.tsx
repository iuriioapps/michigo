import { render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { Dialog } from '@/components/ui/dialog';

import { useShortcut } from './use-shortcut';

function Search({ onFocusSearch }: { onFocusSearch: () => void }) {
    useShortcut({ 'Mod+k': onFocusSearch });

    return <input aria-label="Search" />;
}

function Unmounted({ onRun }: { onRun: () => void }) {
    // The ref is never attached, as for a target that is not rendered yet.
    useShortcut({ k: onRun }, useRef<HTMLElement>(null));

    return null;
}

describe('useShortcut', () => {
    it('listens nowhere, not on the window, while its target is not mounted', async () => {
        const onRun = vi.fn<(...args: unknown[]) => void>();

        render(<Unmounted onRun={onRun} />);
        await userEvent.keyboard('k');

        expect(onRun).not.toHaveBeenCalled();
    });

    it.each(['radio', 'checkbox'] as const)(
        'runs a Mod shortcut from a %s, which keeps its plain keys',
        async type => {
            const onRun = vi.fn<(...args: unknown[]) => void>();
            function Theme() {
                useShortcut({ 'Mod+\\': onRun, 'Space': onRun });

                return <input type={type} aria-label="Dark" />;
            }
            render(<Theme />);
            await userEvent.click(screen.getByRole(type));

            await userEvent.keyboard(' ');
            expect(onRun).not.toHaveBeenCalled();

            await userEvent.keyboard('{Meta>}\\{/Meta}');
            expect(onRun).toHaveBeenCalledOnce();
        }
    );

    it('runs a shortcut, but not while a text field has the focus', async () => {
        const onFocusSearch = vi.fn<(...args: unknown[]) => void>();

        render(<Search onFocusSearch={onFocusSearch} />);

        await userEvent.keyboard('{Meta>}k{/Meta}');
        expect(onFocusSearch).toHaveBeenCalledOnce();

        await userEvent.click(screen.getByRole('textbox', { name: 'Search' }));
        await userEvent.keyboard('{Meta>}k{/Meta}');
        expect(onFocusSearch).toHaveBeenCalledOnce();
    });

    it('leaves keys inside a menu to it', async () => {
        const onRun = vi.fn<(...args: unknown[]) => void>();

        function Page() {
            useShortcut({ u: onRun });

            return (
                <div role="menu" aria-label="Menu">
                    <button type="button" role="menuitem">
                        Item
                    </button>
                </div>
            );
        }

        render(<Page />);
        screen.getByRole('menuitem', { name: 'Item' }).focus();
        await userEvent.keyboard('u');

        expect(onRun).not.toHaveBeenCalled();
    });

    it('leaves keys inside a modal dialog to it', async () => {
        const onRun = vi.fn<(...args: unknown[]) => void>();

        function Page() {
            useShortcut({ u: onRun });

            return (
                <Dialog open onClose={() => undefined} title="Dialog">
                    <button type="button">Inside</button>
                </Dialog>
            );
        }

        render(<Page />);
        // The dialog moves focus inside once it opens.
        await expect.poll(() => screen.getByRole('button', { name: 'Inside' })).toHaveFocus();
        await userEvent.keyboard('u');

        expect(onRun).not.toHaveBeenCalled();
    });
});
