import { act, screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { emitBackground, setSystem } from '../fake/system';
import { createApiStub, renderRoute } from '../test/render';

describe('system states', () => {
    afterEach(() => {
        setSystem('reset');
    });

    it('opens the app once the database is free again', async () => {
        const user = userEvent.setup();
        setSystem({ startup: 'inUse' });
        renderRoute('/');

        await user.click(await screen.findByRole('button', { name: 'Retry' }));

        expect(await screen.findByRole('heading', { name: 'Projects', level: 1 })).toBeVisible();
    });

    it('asks main to quit when the data is from a newer Michigo', async () => {
        const user = userEvent.setup();
        const quit = vi.fn<() => Promise<void>>(() => Promise.resolve());
        const stub = createApiStub();
        setSystem({ startup: 'newer' });
        renderRoute('/', createApiStub({ app: { ...stub.app, quit } }));

        await user.click(await screen.findByRole('button', { name: 'Quit' }));

        await vi.waitFor(() => {
            expect(quit).toHaveBeenCalledOnce();
        });
    });

    it('goes to Reference data from the toast about an update', async () => {
        const user = userEvent.setup();
        const { router } = renderRoute('/');
        await screen.findByRole('heading', { name: 'Projects', level: 1 });

        act(() => {
            emitBackground('referenceUpdate');
        });
        const notices = screen.getByRole('region', { name: 'Notifications' });
        await user.click(await within(notices).findByRole('button', { name: 'Settings' }));

        await expect.poll(() => router.state.location.pathname).toBe('/settings/reference');
    });

    it('keeps the System voice off and warns before a key goes unprotected', async () => {
        const user = userEvent.setup();
        setSystem({ systemVoice: false, keyring: false });
        renderRoute('/settings/audio');

        expect(await screen.findByRole('switch', { name: /System voice/ })).toHaveAttribute(
            'aria-disabled',
            'true'
        );

        await user.fill(screen.getByLabelText('Secret key'), 'secret');
        await user.tab();

        // The dialog is still fading in, so the check is that it is open.
        expect(
            await screen.findByRole('alertdialog', { name: 'Store this key without protection?' })
        ).toHaveAttribute('data-open');
    });
});
