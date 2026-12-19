import { createRouterClient } from '@orpc/server';
import { describe, expect, it, vi } from 'vitest';

import { captureLogs } from '../test/logs';
import { createMainErrors } from './app';
import { createRpcContext, router } from './index';

const electron = vi.hoisted(() => ({
    getPath: vi.fn<(name: string) => string>(name => `/paths/${name}`),
    openPath: vi.fn<(path: string) => Promise<string>>(),
    showOpenDialog: vi.fn<() => Promise<{ canceled: boolean; filePaths: string[] }>>(),
    getFocusedWindow: vi.fn<() => object | null>(() => null)
}));

vi.mock('electron', () => ({
    app: { getPath: electron.getPath, getName: () => 'Michigo', getVersion: () => '1.0.0' },
    shell: { openPath: electron.openPath },
    dialog: { showOpenDialog: electron.showOpenDialog },
    BrowserWindow: { getFocusedWindow: electron.getFocusedWindow },
    ipcMain: { on: () => undefined }
}));

function client() {
    return createRouterClient(router, {
        context: createRpcContext(captureLogs(), createMainErrors())
    });
}

describe('folders', () => {
    it('reports the data folder and opens it and the log folder', async () => {
        electron.openPath.mockResolvedValue('');
        const rpc = client();

        await expect(rpc.folders.data()).resolves.toEqual({ path: '/paths/userData' });
        await rpc.folders.showData();
        await rpc.folders.showLogs();

        expect(electron.openPath.mock.calls).toEqual([['/paths/userData'], ['/paths/logs']]);
    });

    it('fails with a code when the file manager cannot open the folder', async () => {
        electron.openPath.mockResolvedValue('Failed to open path');

        await expect(client().folders.showLogs()).rejects.toMatchObject({ code: 'folders.open' });
    });

    it('returns the picked folder, or null for a canceled dialog', async () => {
        electron.showOpenDialog
            .mockResolvedValueOnce({ canceled: false, filePaths: ['/Backups'] })
            .mockResolvedValueOnce({ canceled: true, filePaths: [] });
        const rpc = client();

        await expect(rpc.folders.choose()).resolves.toEqual({ path: '/Backups' });
        await expect(rpc.folders.choose()).resolves.toEqual({ path: null });
        expect(electron.showOpenDialog).toHaveBeenCalledTimes(2);
        // A folder, which the dialog can also create.
        expect(electron.showOpenDialog).toHaveBeenCalledWith({
            properties: ['openDirectory', 'createDirectory']
        });
    });

    it('opens the dialog on the focused window, and takes no folder as none', async () => {
        const window = { id: 1 };
        electron.getFocusedWindow.mockReturnValue(window);
        electron.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [] });

        await expect(client().folders.choose()).resolves.toEqual({ path: null });
        expect(electron.showOpenDialog).toHaveBeenCalledWith(window, {
            properties: ['openDirectory', 'createDirectory']
        });
    });
});
