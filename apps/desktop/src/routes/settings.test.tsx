import { screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_SETTINGS, type RuntimeInfo, type Settings } from '@michigo/core/schemas';
import { ORPCError } from '@orpc/client';

import { latestRelease, setUpdateStatus } from '../fake/update';
import { readingDefaults, setReadingOptions } from '../lib/reading-options';
import { type ApiStub, createApiStub, dataPath, renderRoute, runtimeInfo } from '../test/render';

describe('settings route', () => {
    afterEach(() => {
        setReadingOptions(readingDefaults);
        setUpdateStatus('upToDate');
    });

    it('opens the release page from About and from the notice on start', async () => {
        const user = userEvent.setup();
        const open = vi.spyOn(window, 'open').mockReturnValue(null);
        setUpdateStatus('available');
        renderRoute('/settings/about');

        const page = await screen.findByRole('main');
        await user.click(await within(page).findByRole('button', { name: 'Download' }));
        expect(open).toHaveBeenLastCalledWith(latestRelease.url);

        // The notice on start carries the same action.
        expect(await screen.findByText('Michigo 1.1.0 is available.')).toBeVisible();
        expect(screen.getAllByRole('button', { name: 'Download' })).toHaveLength(2);
    });

    it('opens on General and changes the Reading options the reader shares', async () => {
        const user = userEvent.setup();
        renderRoute('/settings');

        expect(await screen.findByRole('link', { name: 'General' })).toHaveAttribute(
            'aria-current',
            'page'
        );

        await user.click(screen.getByRole('button', { name: 'Reading options' }));
        await user.click(await screen.findByRole('switch', { name: /Highlight unknown words/ }));

        expect(
            await screen.findByRole('switch', { name: /Highlight unknown words/ })
        ).not.toBeChecked();
    });

    it('marks no theme until the saved one is known, and a new choice at once', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const saved = Promise.withResolvers<Settings>();
        const settings = {
            get: () => saved.promise,
            set: () => new Promise<never>(() => undefined)
        };
        renderRoute('/settings/general', createApiStub({ ...stub, settings }));

        await screen.findByRole('button', { name: 'Reading options' });
        expect(screen.queryByRole('radio', { name: 'System' })).not.toBeInTheDocument();

        saved.resolve({ ...DEFAULT_SETTINGS, theme: 'dark' });
        expect(await screen.findByRole('radio', { name: 'Dark' })).toBeChecked();

        await user.click(screen.getByText('Light'));
        await expect.element(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
    });

    it('shows the saved theme, saves another, and goes back when a save fails', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        await stub.settings.set({ theme: 'dark' }, {});
        const set = vi.fn<typeof stub.settings.set>().mockImplementation(stub.settings.set);
        renderRoute('/settings/general', createApiStub({ settings: { ...stub.settings, set } }));
        const themes = await screen.findByRole('radiogroup', { name: 'Theme' });
        const radio = (name: string) => within(themes).getByRole('radio', { name });

        await expect.poll(() => radio('Dark').matches(':checked')).toBe(true);
        await user.click(within(themes).getByText('Light'));
        await expect.poll(() => set.mock.lastCall?.[0]).toEqual({ theme: 'light' });
        expect(radio('Light')).toBeChecked();

        set.mockRejectedValueOnce(new ORPCError('storage.failed'));
        await user.click(within(themes).getByText('System'));

        expect(await screen.findByText(/storage\.failed/)).toBeInTheDocument();
        expect(radio('Light')).toBeChecked();
    });

    it('saves the Coverage target, and goes back when a save fails', async () => {
        const user = userEvent.setup();
        const api = createApiStub();
        const set = vi.fn<ApiStub['settings']['set']>(api.settings.set);
        renderRoute('/settings/general', { ...api, settings: { ...api.settings, set } });
        const target = await screen.findByRole<HTMLInputElement>('textbox', {
            name: 'Coverage target for all of Michigo'
        });
        expect(target).toHaveValue('95%');

        await user.fill(target, '80');
        await user.tab();
        await expect
            .poll(async () => (await api.settings.get(undefined, {})).coverageTarget)
            .toBe(80);
        expect(target).toHaveValue('80%');

        // An emptied field goes back to the last target.
        await user.click(target);
        target.setSelectionRange(3, 3);
        await user.keyboard('{Backspace}{Backspace}{Backspace}{Tab}');
        await expect.poll(() => target).toHaveValue('80%');
        expect(set).toHaveBeenCalledOnce();

        await user.fill(target, '85');
        await user.keyboard('{Enter}');
        await expect.poll(() => set.mock.calls.length).toBe(2);
        expect(target).toHaveFocus();
        await user.fill(target, '80');
        await user.keyboard('{Enter}');
        await expect.poll(() => set.mock.calls.length).toBe(3);

        set.mockRejectedValueOnce(new ORPCError('storage.failed'));
        await user.click(target);
        await user.keyboard('{ArrowUp}');

        expect(await screen.findByText(/storage\.failed/)).toBeInTheDocument();
        await expect.poll(() => target).toHaveValue('80%');
    });

    it('copies the diagnostics once per click, and says when that fails', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const first = Promise.withResolvers<undefined>();
        const copyDiagnostics = vi
            .fn<typeof stub.app.copyDiagnostics>()
            .mockReturnValueOnce(first.promise)
            .mockRejectedValueOnce(new ORPCError('INTERNAL_SERVER_ERROR'));
        renderRoute('/settings/about', createApiStub({ app: { ...stub.app, copyDiagnostics } }));
        const button = await screen.findByRole('button', { name: 'Copy diagnostics' });

        await user.click(button);
        await expect.poll(() => button.getAttribute('aria-busy')).toBe('true');
        await user.keyboard('{Enter}');
        expect(copyDiagnostics).toHaveBeenCalledOnce();
        expect(screen.queryByText(/Diagnostics copied/)).not.toBeInTheDocument();

        first.resolve(undefined);
        expect(await screen.findByText(/Diagnostics copied/)).toBeInTheDocument();
        await user.keyboard('{Enter}');
        expect(await screen.findByText(/INTERNAL_SERVER_ERROR/)).toBeInTheDocument();
    });

    it('renders runtime details fetched from the main process', async () => {
        renderRoute('/settings/about');

        expect(await screen.findByText('Michigo 1.0.0')).toBeInTheDocument();
        expect(screen.getByText('24.21.0')).toBeInTheDocument();
        expect(screen.getByText('darwin-x64')).toBeInTheDocument();
        expect(screen.getByText('44.4.5')).toBeInTheDocument();
    });

    it('lists every module the main process reported', async () => {
        renderRoute('/settings/about');

        expect(await screen.findByText('@michigo/vocab')).toBeInTheDocument();
        expect(screen.getByText('@michigo/anki')).toBeInTheDocument();
        expect(screen.getAllByText('scaffold')).toHaveLength(2);
    });

    it('shows the code of a failure in main instead of rendering stale chrome', async () => {
        renderRoute(
            '/settings/about',
            createApiStub({
                app: {
                    ...createApiStub().app,
                    info: vi
                        .fn<() => Promise<RuntimeInfo>>()
                        .mockRejectedValue(new ORPCError('anki.closed', { message: 'anki.closed' }))
                }
            })
        );

        expect(
            await screen.findByText('Something went wrong. Error code: anki.closed')
        ).toBeInTheDocument();
    });

    it('omits the electron row when not running inside Electron', async () => {
        const { electron: _electron, ...withoutElectron } = runtimeInfo;

        renderRoute(
            '/settings/about',
            createApiStub({
                app: { ...createApiStub().app, info: () => Promise.resolve(withoutElectron) }
            })
        );

        expect(await screen.findByText('Michigo 1.0.0')).toBeInTheDocument();
        expect(screen.getByText('Node.js')).toBeInTheDocument();
        expect(screen.queryByText('Electron')).not.toBeInTheDocument();
    });

    it("never shows oRPC's own message for a failure main did not plan", async () => {
        renderRoute(
            '/settings/about',
            createApiStub({
                app: {
                    ...createApiStub().app,
                    info: () => Promise.reject(new ORPCError('INTERNAL_SERVER_ERROR'))
                }
            })
        );

        expect(
            await screen.findByText('Something went wrong. Error code: INTERNAL_SERVER_ERROR')
        ).toBeInTheDocument();
        expect(screen.queryByText(/Internal server error/i)).not.toBeInTheDocument();
    });

    it('keeps one active JLPT list', async () => {
        const user = userEvent.setup();
        renderRoute('/settings/reference');

        const second = await screen.findByRole('radio', { name: 'jlpt-n5-n1' });
        await user.click(second);

        expect(second).toBeChecked();
        expect(
            screen.getByRole('radio', { name: 'JLPT vocabulary list (unofficial)' })
        ).not.toBeChecked();
    });

    it('names each row button with its item, after the word it shows', async () => {
        renderRoute('/settings/reference');

        // The same visible word on every row, told apart by the item.
        expect(
            await screen.findByRole('button', { name: 'Update JMdict (English)' })
        ).toHaveTextContent('Update');
        expect(screen.getByRole('button', { name: 'Refresh Jiten global list' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Remove JMnedict' })).toBeVisible();
        expect(
            screen.getByRole('button', { name: 'Cancel the download of UniDic Pitch dictionary' })
        ).toBeVisible();
    });

    it('leaves the active list alone when an arrow key moves on a row button', async () => {
        const user = userEvent.setup();
        renderRoute('/settings/reference');

        const active = await screen.findByRole('radio', { name: 'Jiten global list' });
        const remove = screen.getByRole('button', { name: 'Remove BCCWJ' });
        remove.focus();
        expect(remove).toHaveFocus();
        await user.keyboard('{ArrowUp}');

        expect(active).toBeChecked();
        expect(screen.getByRole('radio', { name: 'BCCWJ' })).not.toBeChecked();
    });

    it('moves focus to the next rule when one is removed', async () => {
        const user = userEvent.setup();
        renderRoute('/settings/anki');

        await user.click(
            await screen.findByRole('button', { name: /Remove the rule for Core 2k/ })
        );

        expect(screen.getByRole('button', { name: /Remove the rule for Mining/ })).toHaveFocus();
    });

    it('keeps the templates of each card format apart', async () => {
        const user = userEvent.setup();
        renderRoute('/settings/anki');

        const notes = await screen.findByRole('textbox', { name: 'Template of Notes' });
        await user.type(notes, '{{}notes}');
        await user.click(screen.getByText('Reading', { selector: 'label' }));

        expect(screen.getByRole('textbox', { name: 'Template of Notes' })).toHaveValue('');
    });

    it('asks before a Snapshot is restored', async () => {
        const user = userEvent.setup();
        renderRoute('/settings/backup');

        const restores = await screen.findAllByRole('button', {
            name: /^Restore the Snapshot of /
        });
        // Each row's button names its own Snapshot.
        const names = restores.map(button => button.getAttribute('aria-label'));
        expect(new Set(names).size).toBe(restores.length);

        await user.click(restores[0]!);

        expect(
            await screen.findByRole('alertdialog', { name: `${names[0]}?` })
        ).toBeInTheDocument();
    });

    it('asks before restoring a picked Backup', async () => {
        const user = userEvent.setup();
        renderRoute('/settings/backup');

        await user.upload(
            await screen.findByLabelText('Restore from a Backup'),
            new File(['zip'], 'backup.zip')
        );

        expect(
            await screen.findByRole('alertdialog', { name: 'Restore from a Backup?' })
        ).toBeInTheDocument();
    });

    it.each([
        ['win32-x64', 'Show in File Explorer'],
        ['linux-x64', 'Open data folder']
    ])('names the file manager of %s', async (platform, name) => {
        const stub = createApiStub();
        renderRoute(
            '/settings/general',
            createApiStub({
                app: { ...stub.app, info: () => Promise.resolve({ ...runtimeInfo, platform }) }
            })
        );

        expect(await screen.findByRole('button', { name })).toBeVisible();
    });

    it('shows the data folder main reports and opens it', async () => {
        const user = userEvent.setup();
        const showData = vi.fn<() => Promise<void>>(() => Promise.resolve());
        renderRoute(
            '/settings/general',
            createApiStub({ folders: { ...createApiStub().folders, showData } })
        );

        expect(await screen.findByText(dataPath)).toBeVisible();

        // The stub's main runs on macOS.
        await user.click(await screen.findByRole('button', { name: 'Show in Finder' }));

        expect(showData).toHaveBeenCalledOnce();
    });

    it('sets the Backup folder that was chosen and keeps it when the dialog is canceled', async () => {
        const user = userEvent.setup();
        const choose = vi
            .fn<() => Promise<{ path: string | null }>>()
            .mockResolvedValueOnce({ path: '/Backups/Picked' })
            .mockResolvedValueOnce({ path: null });
        const { queryClient } = renderRoute(
            '/settings/backup',
            createApiStub({ folders: { ...createApiStub().folders, choose } })
        );

        const button = await screen.findByRole('button', { name: 'Choose folder' });
        await user.click(button);

        expect(await screen.findByText('/Backups/Picked')).toBeVisible();

        await user.click(button);
        await expect.poll(() => choose.mock.calls.length).toBe(2);
        // No mutation runs once the canceled dialog's result is applied.
        await expect.poll(() => queryClient.isMutating()).toBe(0);

        expect(screen.getByText('/Backups/Picked')).toBeVisible();
    });

    it('says when the log folder cannot be opened', async () => {
        const user = userEvent.setup();
        renderRoute(
            '/settings/about',
            createApiStub({
                folders: {
                    ...createApiStub().folders,
                    showLogs: () => Promise.reject(new ORPCError('folders.open'))
                }
            })
        );

        await user.click(await screen.findByRole('button', { name: 'Open log folder' }));

        expect(
            await screen.findByText(
                'Michigo could not open the folder. It may have been moved or deleted.'
            )
        ).toBeInTheDocument();
    });

    it('shows the code when main cannot report the data folder', async () => {
        renderRoute(
            '/settings/general',
            createApiStub({
                folders: {
                    ...createApiStub().folders,
                    data: () => Promise.reject(new ORPCError('INTERNAL_SERVER_ERROR'))
                }
            })
        );

        expect(
            await screen.findByText('Something went wrong. Error code: INTERNAL_SERVER_ERROR')
        ).toBeInTheDocument();
    });
});
