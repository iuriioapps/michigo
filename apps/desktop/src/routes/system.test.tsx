import type { StartupState } from '@michigo/core/schemas';
import { EventPublisher, ORPCError } from '@orpc/client';
import { act, screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { emitBackground, setSystem } from '../fake/system';
import { createApiStub, renderRoute, startupStates } from '../test/render';

// A start whose states the test sends, as main does.
function controlledStart(first: StartupState) {
    const states = new EventPublisher<{ state: StartupState }>();
    const stub = createApiStub();
    const retryStartup = vi
        .fn<typeof stub.app.retryStartup>()
        .mockImplementation(() => Promise.resolve());
    const startup = async () => {
        const stream = states.subscribe('state');
        states.publish('state', first);

        return stream;
    };
    const send = (state: StartupState) => {
        act(() => {
            states.publish('state', state);
        });
    };

    return {
        api: createApiStub({ app: { ...stub.app, startup, retryStartup } }),
        retryStartup,
        send
    };
}

describe('system states', () => {
    afterEach(() => {
        setSystem('reset');
    });

    it('keeps the screen and the focus while main tries again, and opens the app once it is free', async () => {
        const user = userEvent.setup();
        const inUse = { state: 'failed', code: 'storage.inUse' } as const;
        const { api, retryStartup, send } = controlledStart(inUse);
        renderRoute('/', api);

        const retry = await screen.findByRole('button', { name: 'Retry' });
        expect(screen.getByRole('alert')).toHaveTextContent('Another process is using');
        await user.click(retry);
        send({ state: 'opening' });

        await expect.poll(() => retry.getAttribute('aria-busy')).toBe('true');
        await user.keyboard('{Enter}');
        expect(retryStartup).toHaveBeenCalledOnce();

        send(inUse);
        await expect.poll(() => retry.getAttribute('aria-busy')).toBeNull();
        expect(retry).toHaveFocus();

        await user.keyboard('{Enter}');
        send({ state: 'ready' });
        expect(await screen.findByRole('heading', { name: 'Projects', level: 1 })).toBeVisible();
        expect(retryStartup).toHaveBeenCalledTimes(2);
    });

    it('recovers a Project page whose read failed behind the start-up screen', async () => {
        const user = userEvent.setup();
        const { api, send } = controlledStart({ state: 'failed', code: 'storage.inUse' });
        const { id } = await api.projects.create({ name: 'Lantern Street' }, {});
        const loaded = await api.projects.list(undefined, {});
        const list = vi
            .fn<typeof api.projects.list>()
            .mockRejectedValue(new ORPCError('storage.inUse'));
        renderRoute(`/projects/${id}`, { ...api, projects: { ...api.projects, list } });
        const retry = await screen.findByRole('button', { name: 'Retry' });
        await expect.poll(() => list.mock.calls.length).toBeGreaterThan(0);

        list.mockResolvedValue(loaded);
        await user.click(retry);
        send({ state: 'ready' });

        expect(
            await screen.findByRole('heading', { name: 'Lantern Street', level: 1 })
        ).toBeVisible();
    });

    it('says that Michigo is loading when the database takes a while to open', async () => {
        const { api } = controlledStart({ state: 'opening' });
        renderRoute('/', api);

        expect(await screen.findByRole('heading', { name: 'Loading…', level: 1 })).toBeVisible();
    });

    it('keeps the open page while main restarts the storage worker', async () => {
        const user = userEvent.setup();
        const { api, send } = controlledStart({ state: 'ready' });
        renderRoute('/projects/hoshi/settings', api);
        const name = await screen.findByRole('textbox', { name: 'Name' });
        await user.fill(name, 'Typed and not saved');

        send({ state: 'opening' });
        send({ state: 'ready' });

        expect(name).toBeInTheDocument();
        expect(name).toHaveValue('Typed and not saved');
    });

    it('keeps the open page when the start-up stream is lost later', async () => {
        const stub = createApiStub();
        const lost = Promise.withResolvers<undefined>();
        const startup: typeof stub.app.startup = async () =>
            (async function* () {
                yield { state: 'ready' } as const;
                await lost.promise;
            })();
        const write = vi.fn<typeof stub.log.write>().mockResolvedValue(undefined);
        renderRoute('/', createApiStub({ app: { ...stub.app, startup }, log: { write } }));
        const heading = await screen.findByRole('heading', { name: 'Projects', level: 1 });

        lost.reject(new ORPCError('INTERNAL_SERVER_ERROR'));

        await expect.poll(() => write.mock.calls.length).toBe(1);
        expect(heading).toBeVisible();
    });

    it('sends one retry from the general failure screen while main tries again', async () => {
        const user = userEvent.setup();
        const { api, retryStartup, send } = controlledStart({
            state: 'failed',
            code: 'storage.failed'
        });
        renderRoute('/', api);

        const retry = await screen.findByRole('button', { name: 'Try again' });
        expect(screen.queryByText(/sidebar/)).not.toBeInTheDocument();
        await user.click(retry);
        send({ state: 'opening' });
        await expect.poll(() => retry.getAttribute('aria-busy')).toBe('true');
        await user.keyboard('{Enter}');

        expect(retryStartup).toHaveBeenCalledOnce();
    });

    it('listens again on Try again when the start-up stream itself failed', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const startup = vi
            .fn<typeof stub.app.startup>()
            .mockRejectedValueOnce(new ORPCError('INTERNAL_SERVER_ERROR'))
            .mockImplementation(startupStates({ state: 'ready' }));
        renderRoute('/', createApiStub({ app: { ...stub.app, startup } }));

        expect(await screen.findByText(/INTERNAL_SERVER_ERROR/)).toBeVisible();
        await user.click(screen.getByRole('button', { name: 'Try again' }));

        expect(await screen.findByRole('heading', { name: 'Projects', level: 1 })).toBeVisible();
    });

    it('asks main to quit when the data is from a newer Michigo', async () => {
        const user = userEvent.setup();
        const quit = vi.fn<() => Promise<void>>(() => Promise.resolve());
        const stub = createApiStub();
        const startup = startupStates({ state: 'failed', code: 'storage.newer' });
        renderRoute('/', createApiStub({ app: { ...stub.app, quit, startup } }));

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
