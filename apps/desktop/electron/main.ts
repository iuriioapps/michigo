import path from 'node:path';
import process from 'node:process';
import { setTimeout as setTimeoutAsync } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';

import type { Logger } from '@michigo/core';
import type { Theme } from '@michigo/core/schemas';
import { createLogFile, createLogger } from '@michigo/log';
import type { Fetch } from '@michigo/manifest';
import { createStorageClient } from '@michigo/storage';
import { TOKENIZER_BUILD } from '@michigo/tokenizer';
import {
    BrowserWindow,
    Menu,
    type MenuItemConstructorOptions,
    app,
    nativeTheme,
    net,
    session,
    shell
} from 'electron';

import { createBatchReader } from './batch';
import { resolveDataDir } from './data-dir';
import { developmentBuild, developmentManifest } from './development';
import { watchMainThread } from './main-thread-watch';
import { createManifestSource } from './manifest-source';
import { createRpcContext, registerRpc } from './rpc';
import { createMainErrors } from './rpc/app';
import { runSmoke } from './smoke';
import { createStartup } from './startup';
import type { StorageWorkerData } from './storage-worker';
import { createTokenizer, warmUp } from './tokenizer';
import { createTokenizerSetup } from './tokenizer-setup';

// import.meta.dirname is unavailable once bundled; derive it from the URL.
const moduleDir = path.dirname(fileURLToPath(import.meta.url));

// Production loads over file://, hence `base: "./"` in vite.config.ts.
const rendererUrl =
    process.env['VITE_DEV_SERVER_URL'] ??
    pathToFileURL(path.join(moduleDir, '../dist/index.html')).href;

// Only https links leave the app, and they go to the system browser.
function openExternally(url: string): void {
    if (URL.parse(url)?.protocol === 'https:') {
        void shell.openExternal(url);
    }
}

// Replaces Electron's default menu, which ships Reload and DevTools in the
// packaged app. The Edit menu stays: without it, copy and paste stop working
// on macOS.
function buildMenu(): Menu {
    const devItems: MenuItemConstructorOptions[] = app.isPackaged
        ? []
        : [
              { role: 'reload' },
              { role: 'forceReload' },
              { role: 'toggleDevTools' },
              { type: 'separator' }
          ];

    // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- buildFromTemplate is Electron's factory for Menu.
    return Menu.buildFromTemplate([
        process.platform === 'darwin' ? { role: 'appMenu' } : { role: 'fileMenu' },
        { role: 'editMenu' },
        {
            label: 'View',
            submenu: [
                ...devItems,
                { role: 'resetZoom' },
                { role: 'zoomIn' },
                { role: 'zoomOut' },
                { type: 'separator' },
                { role: 'togglefullscreen' }
            ]
        },
        { role: 'windowMenu' }
    ]);
}

// `net.fetch` follows the system proxy.
const fetch: Fetch = async (url, init) => net.fetch(url, init);

const MAIN_ERROR = 'main.uncaught';

// Keeps the code while no page listens, for example while a window loads, and
// hands it to the next page once. A later reload does not show it again.
const mainErrors = createMainErrors();
let quitting = false;
// Starts a second after the first window shows. Creating and first painting the window
// block main for about 80 ms on every launch, and startup has its own budget.
let watchingMainThread = false;

function reportMainError(log: Logger): void {
    mainErrors.report(MAIN_ERROR);
    if (BrowserWindow.getAllWindows().length > 0) {
        return;
    }
    // A failure during startup can come before the first window, which would leave only
    // a dock icon. Not while quitting, or a window would flash before exit.
    if (app.isReady() && !quitting) {
        try {
            createWindow(log);
        } catch (error) {
            log.error('app', 'window.failed', {}, error);
        }
    }
}

/** The page background of each theme (`--color-bg-base`), which shows before the page paints and while a resize catches up. */
function pageColor(): string {
    return nativeTheme.shouldUseDarkColors ? '#04070f' : '#fcfdff';
}

// Chromium then matches `prefers-color-scheme` to it, so the page needs no script for its theme.
function applyTheme(theme: Theme): void {
    nativeTheme.themeSource = theme;
}

function createWindow(log: Logger): void {
    const window = new BrowserWindow({
        width: 1100,
        height: 750,
        backgroundColor: pageColor(),
        // Avoids a flash of empty chrome before the renderer paints.
        show: false,
        // The design puts the traffic lights inside the sidebar, so macOS loses its
        // title bar and the sidebar supplies its own drag strip. Other platforms
        // keep their normal frame until there is a design for them.
        // The lights sit in the sidebar's 44 px drag band and inside its 72 px rail.
        ...(process.platform === 'darwin'
            ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 16, y: 14 } }
            : {}),
        webPreferences: {
            preload: path.join(moduleDir, 'preload.cjs'),
            // Electron's security baseline: the renderer is a locked-down browser
            // tab with no Node access. Everything it needs goes through preload.
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
            devTools: !app.isPackaged
        }
    });

    // The app is a single page with hash routing, so it never navigates for
    // real. A link in user content must not replace the app or open a window.
    window.webContents.on('will-navigate', (event, url) => {
        event.preventDefault();
        openExternally(url);
    });
    window.webContents.setWindowOpenHandler(({ url }) => {
        openExternally(url);

        return { action: 'deny' };
    });

    window.once('ready-to-show', () => {
        window.show();
        if (!watchingMainThread) {
            watchingMainThread = true;
            setTimeout(() => watchMainThread(log), 1000).unref();
        }
    });

    void window.loadURL(rendererUrl);
}

// A development build keeps its data and log apart: a newer schema on a branch would lock the installed
// app out of the learner's database. An explicit folder, as the e2e tests pass, wins.
if (!app.isPackaged && !app.commandLine.hasSwitch('user-data-dir')) {
    app.setPath('userData', path.join(app.getPath('appData'), `${app.getName()} Dev`));
    // On macOS the log folder does not follow, and only one process may own a log file.
    app.setAppLogsPath(path.join(app.getPath('userData'), 'logs'));
}

if (app.commandLine.hasSwitch('smoke-tokenize')) {
    // For CI, on a packaged app. It takes no input, opens no window and no database, and ends.
    const { dataDir } = resolveDataDir(process.env['MICHIGO_DATA_DIR'], app.getPath('userData'));
    const tokenizer = createTokenizer({
        moduleDir,
        dataDir,
        homeDir: app.getPath('home'),
        onLog: () => undefined,
        onExit: () => undefined
    });

    void app
        .whenReady()
        .then(async () => runSmoke(tokenizer, dataDir))
        .then(
            code => {
                app.exit(code);
            },
            () => {
                app.exit(1);
            }
        );
    // A second launch could not open the database, so it quits (the else branch at the
    // end) and the running instance takes focus.
} else if (app.requestSingleInstanceLock()) {
    const { dataDir, logsDir } = resolveDataDir(
        process.env['MICHIGO_DATA_DIR'],
        app.getPath('userData')
    );
    if (logsDir !== undefined) {
        app.setAppLogsPath(logsDir);
    }
    const logFile = createLogFile(app.getPath('logs'));
    const logOptions = {
        write: (line: string) => {
            logFile.write(line);
        },
        dataDir,
        homeDir: app.getPath('home')
    };
    const log = {
        main: createLogger({ process: 'main', ...logOptions }),
        renderer: createLogger({ process: 'renderer', ...logOptions })
    };

    // A listener here also replaces Electron's own error box, which would show the raw
    // message. The window shows only the code.
    process.on('uncaughtException', error => {
        log.main.error('process', 'uncaught.exception', {}, error);
        reportMainError(log.main);
    });
    process.on('unhandledRejection', reason => {
        log.main.error('process', 'unhandled.rejection', {}, reason);
        reportMainError(log.main);
    });
    log.main.info('app', 'app.start', {
        version: app.getVersion(),
        electron: process.versions.electron,
        platform: `${process.platform}-${process.arch}`
    });

    const startup = createStartup(() => {
        storage.retry();
    });
    const themed = Promise.withResolvers<void>();
    const loadTheme = async () => {
        try {
            applyTheme((await storage.stores().settings.get()).theme);
        } catch {
            // The worker logs why, and the theme stays as it is.
        }
    };
    const storage = createStorageClient({
        start: () => {
            const workerData: StorageWorkerData = { dataDir, homeDir: app.getPath('home') };

            return new Worker(path.join(moduleDir, 'storage-worker.js'), { workerData });
        },
        onState: state => {
            startup.set(state);
            // Each time, so a database that opens on Retry brings its theme too.
            if (state.state === 'ready') {
                void loadTheme().finally(themed.resolve);
            } else if (state.state === 'failed') {
                themed.resolve();
            }
        },
        onLog: logOptions.write,
        onError: error => {
            log.main.error('storage', 'storage.worker.failed', {}, error);
        }
    });

    const manifest = createManifestSource({
        savedUrl: async () => (await storage.stores().settings.get()).manifestUrl,
        fetch,
        ...(app.isPackaged ? {} : developmentManifest(process.env))
    });
    const tokenizerSetup = createTokenizerSetup({
        dataDir,
        ...((app.isPackaged ? undefined : developmentBuild(process.env)) ?? {
            build: TOKENIZER_BUILD,
            urls: manifest.archiveUrls
        }),
        fetch,
        log: log.main
    });

    const tokenizer = createTokenizer({
        moduleDir,
        dataDir,
        homeDir: app.getPath('home'),
        onLog: logOptions.write,
        onExit: exitCode => {
            log.main.error('tokenizer', 'tokenizer.process.stopped', { exitCode });
        }
    });

    const batch = createBatchReader(
        data => new Worker(path.join(moduleDir, 'batch-worker.js'), { workerData: data })
    );

    nativeTheme.on('updated', () => {
        for (const window of BrowserWindow.getAllWindows()) {
            window.setBackgroundColor(pageColor());
        }
    });
    app.on('second-instance', () => {
        const [window] = BrowserWindow.getAllWindows();

        if (window !== undefined) {
            if (window.isMinimized()) {
                window.restore();
            }
            window.focus();
        }
    });

    void app.whenReady().then(async () => {
        // Electron grants every permission by default. Deny them all (camera,
        // notifications, geolocation, ...) until a feature needs a specific one.
        session.defaultSession.setPermissionRequestHandler(
            (_webContents, _permission, callback) => {
                callback(false);
            }
        );
        session.defaultSession.setPermissionCheckHandler(() => false);
        Menu.setApplicationMenu(buildMenu());
        registerRpc(
            rendererUrl,
            createRpcContext({
                log,
                logTail: count => logFile.tail(count),
                mainErrors,
                startup,
                tokenizerSetup,
                tokenizer,
                batch,
                manifest,
                stores: actionId => storage.stores(actionId),
                applyTheme,
                dataDir
            })
        );
        void tokenizerSetup.start();
        void warmUp(tokenizerSetup, tokenizer);
        // The first frame has the saved theme. A database that is slow to open, as during a
        // migration, does not hold the window back.
        await Promise.race([themed.promise, setTimeoutAsync(300)]);
        // An error during the wait has opened one already, and a quit wants none.
        if (!quitting && BrowserWindow.getAllWindows().length === 0) {
            createWindow(log.main);
        }

        app.on('activate', () => {
            // macOS keeps the app running with no windows; recreate on dock click.
            if (!quitting && BrowserWindow.getAllWindows().length === 0) {
                createWindow(log.main);
            }
        });
    });

    // Holds the quit until the database is closed and the last lines (often the error that led to
    // it) reach the disk, for at most 2 s so a stalled disk cannot block quitting. A SQLite
    // statement that is running still ends first. will-quit is the last stage and the windows are
    // closed, so exit() ends the app; a second app.quit() after preventDefault() does not. exit()
    // also skips the `quit` event, so cleanup belongs in will-quit.
    app.on('before-quit', () => {
        quitting = true;
    });

    app.on('will-quit', event => {
        event.preventDefault();
        tokenizer.close();
        const timeout = new Promise(resolve => {
            setTimeout(resolve, 2000);
        });
        void Promise.race([
            Promise.all([storage.close(), tokenizerSetup.stop()]).then(() => logFile.flushed()),
            timeout
        ]).then(() => {
            app.exit();
        });
    });

    app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') {
            app.quit();
        }
    });
} else {
    app.quit();
}
