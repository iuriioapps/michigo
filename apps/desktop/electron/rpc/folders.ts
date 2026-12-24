import { MichigoError } from '@michigo/core';
import { BrowserWindow, type OpenDialogOptions, app, dialog, shell } from 'electron';

import { os } from './base';

// shell.openPath answers with an error message, or an empty string when it opened the folder.
async function open(path: string): Promise<void> {
    const failure = await shell.openPath(path);

    if (failure !== '') {
        throw new MichigoError('folders.open');
    }
}

export const folders = {
    data: os.folders.data.handler(({ context }) => ({ path: context.dataDir })),
    showData: os.folders.showData.handler(({ context }) => open(context.dataDir)),
    showLogs: os.folders.showLogs.handler(() => open(app.getPath('logs'))),
    choose: os.folders.choose.handler(async () => {
        const window = BrowserWindow.getFocusedWindow();
        const options: OpenDialogOptions = { properties: ['openDirectory', 'createDirectory'] };
        const result = await (window === null
            ? dialog.showOpenDialog(options)
            : dialog.showOpenDialog(window, options));

        return { path: result.canceled ? null : (result.filePaths[0] ?? null) };
    })
};
