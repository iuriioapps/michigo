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

    it('runs a shortcut, but not while a text field has the focus', async () => {
        const onFocusSearch = vi.fn<(...args: unknown[]) => void>();

        render(<Search onFocusSearch={onFocusSearch} />);

        await userEvent.keyboard('{Meta>}k{/Meta}');
        expect(onFocusSearch).toHaveBeenCalledOnce();

        await userEvent.click(screen.getByRole('textbox', { name: 'Search' }));
        await userEvent.keyboard('{Meta>}k{/Meta}');
        expect(onFocusSearch).toHaveBeenCalledOnce();
    });

    it('leaves keys inside a menu or a modal dialog to them', async () => {
        const onRun = vi.fn<(...args: unknown[]) => void>();

        function Page() {
            useShortcut({ u: onRun });

            return (
                <>
                    <div role="menu" aria-label="Menu">
                        <button type="button" role="menuitem">
                            Item
                        </button>
                    </div>
                    <Dialog open onClose={() => undefined} title="Dialog" closeLabel="Close">
                        <button type="button">Inside</button>
                    </Dialog>
                </>
            );
        }

        render(<Page />);
        await userEvent.keyboard('u');
        expect(onRun).not.toHaveBeenCalled();
        screen.getByRole('menuitem', { name: 'Item', hidden: true }).focus();
        await userEvent.keyboard('u');

        expect(onRun).not.toHaveBeenCalled();
    });
});
