import { render, screen } from '@testing-library/react';
import { useState } from 'react';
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
});
