import { render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import '../../i18n';
import { Switch } from '../ui/switch';
import { SidePanel } from './side-panel';

function Reader() {
    const [open, setOpen] = useState(false);

    return (
        <div className="relative flex">
            <button type="button" lang="ja" onClick={() => setOpen(true)}>
                寿命
            </button>
            <SidePanel
                open={open}
                mode="over"
                aria-label="Word detail"
                onClose={() => setOpen(false)}
            >
                <label>
                    <Switch />
                    Known
                </label>
            </SidePanel>
        </div>
    );
}

// The panel was opened elsewhere, so focus returns to the open word, not the opener.
function Words() {
    const [open, setOpen] = useState(true);
    const word = useRef<HTMLButtonElement>(null);

    return (
        <div className="relative flex">
            <button ref={word} type="button" lang="ja">
                魔法
            </button>
            <SidePanel
                open={open}
                finalFocus={word}
                aria-label="Word detail"
                onClose={() => setOpen(false)}
            >
                <p>Detail</p>
            </SidePanel>
        </div>
    );
}

describe('SidePanel', () => {
    it('focuses its first control on open, and Escape closes it and returns focus', async () => {
        render(<Reader />);
        const word = screen.getByRole('button', { name: '寿命' });

        await userEvent.click(word);

        expect(await screen.findByRole('dialog', { name: 'Word detail' })).toBeInTheDocument();
        await expect.poll(() => document.activeElement).toBe(screen.getByRole('switch'));

        await userEvent.keyboard('{Escape}');

        await expect
            .poll(() => screen.queryByRole('dialog', { name: 'Word detail' }))
            .not.toBeInTheDocument();
        expect(word).toHaveFocus();
    });

    it('returns focus to the element finalFocus names', async () => {
        render(<Words />);

        await userEvent.click(screen.getByRole('button', { name: 'Close' }));

        await expect
            .poll(() => screen.queryByRole('dialog', { name: 'Word detail' }))
            .not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: '魔法' })).toHaveFocus();
    });
});
