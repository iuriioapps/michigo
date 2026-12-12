// @vitest-environment node
import { createLogger } from '@michigo/log';
import { createRouterClient } from '@orpc/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const electron = vi.hoisted(() => ({
    getPath: vi.fn<(name: string) => string>(name => `/paths/${name}`),
    openPath: vi.fn<(path: string) => Promise<string>>(),
    showOpenDialog: vi.fn<() => Promise<{ canceled: boolean; filePaths: string[] }>>()
}));

vi.mock('electron', () => ({
    app: { getPath: electron.getPath, getName: () => 'Michigo', getVersion: () => '1.0.0' },
    shell: { openPath: electron.openPath },
    dialog: { showOpenDialog: electron.showOpenDialog },
    BrowserWindow: { getFocusedWindow: () => null },
    ipcMain: { on: () => undefined }
}));

const { createMainErrors } = await import('./app');
const { createRpcContext, router } = await import('./index');

const logger = (process: 'main' | 'renderer') =>
    createLogger({ process, write: () => undefined, dataDir: '/data', homeDir: '/home/learner' });

function client() {
    return createRouterClient(router, {
        context: createRpcContext(
            { main: logger('main'), renderer: logger('renderer') },
            createMainErrors()
        )
    });
}

describe('folders', () => {
    beforeEach(() => {
        electron.openPath.mockReset();
        electron.showOpenDialog.mockReset();
    });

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
        // A folder, which the dialog can also create.
        expect(electron.showOpenDialog).toHaveBeenCalledWith({
            properties: ['openDirectory', 'createDirectory']
        });
    });
});
