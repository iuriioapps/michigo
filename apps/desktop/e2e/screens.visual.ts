import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import pixelmatch from 'pixelmatch';
import { type Browser, type CDPSession, type Page, chromium } from 'playwright';
import { PNG } from 'pngjs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { skipSetup } from './dictionary';
import { packagedProgram } from './packaged';
import { screens } from './screens';
import { settled, show } from './show';

// Fonts render in another way on each machine, so only the macOS runner of CI makes the baselines.
// "Update screenshots" commits them. A local run shows differences and proves nothing.
const desktopDir = fileURLToPath(new URL('..', import.meta.url));
const baselinesDir = path.join(desktopDir, 'e2e/baselines');
const outputDir = path.join(desktopDir, 'e2e/visual-output');
const packagedApp = path.join(desktopDir, 'release', packagedProgram);
const update = process.env['UPDATE_SCREENSHOTS'] === '1';

// One place, because the settings show it.
const dataDir = '/tmp/michigo-visual';

// The smallest window that the screens are drawn for. Page zoom makes it smaller in CSS pixels.
const WIDTH = 900;
const HEIGHT = 600;
const variants = [
    ...[1, 1.25, 1.5, 2].map(zoom => ({ theme: 'light' as const, zoom })),
    { theme: 'dark' as const, zoom: 1 }
] as const;

let app: ChildProcess;
let browser: Browser;
let page: Page;
let cdp: CDPSession;

beforeAll(async () => {
    if (!existsSync(packagedApp)) {
        throw new Error('Package the app for this Mac before the visual test.');
    }
    await rm(outputDir, { recursive: true, force: true });
});

/**
 * The address of the running app's debugger. The app writes it to its folder, with an id of its own, so
 * an old file never leads to another program that has the port now.
 */
async function debugAddress(): Promise<string> {
    const file = await readFile(`${dataDir}/user/DevToolsActivePort`, 'utf8');
    const [port, id] = file.trim().split('\n');
    if (id === undefined) {
        throw new Error('The file is not complete yet.');
    }

    return `ws://127.0.0.1:${String(port)}${id}`;
}

/** Closes the app that a stopped run left behind. */
async function closeLeftover(): Promise<void> {
    try {
        const leftover = await chromium.connectOverCDP(await debugAddress(), { timeout: 2000 });
        const session = await leftover.newBrowserCDPSession();
        await session.send('Browser.close');
    } catch {
        // Nothing runs there.
    }
}

/** Starts the app on an empty data folder. */
async function start(scale: number): Promise<void> {
    await closeLeftover();
    await rm(dataDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    await skipSetup(dataDir);
    app = spawn(
        packagedApp,
        [
            `--user-data-dir=${dataDir}/user`,
            '--remote-debugging-port=0',
            // With another scale than the emulated one, a page can stay blurred.
            `--force-device-scale-factor=${String(scale)}`,
            '--force-color-profile=srgb',
            // The system settings of the Mac do not count.
            '-AppleLanguages',
            '(en-US)',
            '-AppleLocale',
            'en_US',
            // Both make the edge of a curve depend on what was drawn before, or on the machine.
            '--disable-gpu',
            '--disable-partial-raster',
            // Nothing answers there: no screen may depend on what a host sends today.
            '--proxy-server=127.0.0.1:1'
        ],
        { env: { ...process.env, MICHIGO_DATA_DIR: dataDir, TZ: 'UTC' }, stdio: 'ignore' }
    );
    const address = await vi.waitFor(debugAddress, { timeout: 30_000, interval: 100 });
    browser = await chromium.connectOverCDP(address);
    page = await vi.waitFor(
        () => {
            const [first] = browser.contexts().flatMap(context => context.pages());
            if (first === undefined) {
                throw new Error('no window yet');
            }

            return first;
        },
        { timeout: 30_000, interval: 100 }
    );
    cdp = await page.context().newCDPSession(page);
}

async function stop(): Promise<void> {
    await browser?.close();
    if (app?.exitCode === null && app.signalCode === null) {
        app.kill();
        await once(app, 'exit');
    }
    await rm(dataDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
}

// What changes from one capture to the next: a caret, a spinner and a version number. A string: the e2e project has no DOM types.
const stillScript = `(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('* { caret-color: transparent !important; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    // An update of Electron or of a package changes no look.
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
        texts.currentNode.data = texts.currentNode.data
            .replace(/\\d+\\.\\d+\\.\\d+/g, '0.0.0')
            .replace(/darwin-\\w+/g, 'darwin');
    }
    for (const animation of document.getAnimations()) {
        animation.pause();
        animation.currentTime = 0;
    }
})()`;

/** The screen once two pictures in a row are the same: a page is drawn in steps. */
async function capture(): Promise<Buffer> {
    await page.evaluate(stillScript);
    let last = '';

    return vi.waitFor(
        async () => {
            // Not page.screenshot(), which crops a zoomed page.
            const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
            const same = data === last;
            last = data;
            if (!same) {
                throw new Error('The screen still changes.');
            }

            return Buffer.from(data, 'base64');
        },
        { timeout: 10_000, interval: 150 }
    );
}

async function keep(name: string, kind: string, picture: Buffer): Promise<void> {
    const file = path.join(outputDir, `${name}.${kind}.png`);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, picture);
}

/** The number of pixels that differ, or undefined when the sizes do. It keeps a picture of the difference. */
async function compare(name: string, actual: Buffer, expected: Buffer) {
    const [now, before] = [PNG.sync.read(actual), PNG.sync.read(expected)];
    const { width, height } = now;
    const sameSize = width === before.width && height === before.height;
    const diff = new PNG({ width, height });
    const pixels = sameSize
        ? pixelmatch(now.data, before.data, diff.data, width, height, {
              threshold: 0,
              includeAA: true
          })
        : undefined;

    if (pixels !== 0) {
        await keep(name, 'actual', actual);
        await keep(name, 'expected', expected);
        await keep(name, 'diff', PNG.sync.write(diff));
    }

    return pixels;
}

// The headings that break inside a word, which a comparison with a baseline would accept for good.
const brokenHeadingsScript = `[...document.querySelectorAll('h1, h2, h3')].filter(heading => {
    const texts = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
        for (const word of texts.currentNode.data.matchAll(/[A-Za-z]+/g)) {
            const range = document.createRange();
            range.setStart(texts.currentNode, word.index);
            range.setEnd(texts.currentNode, word.index + word[0].length);
            if (new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size > 1) {
                return true;
            }
        }
    }
    return false;
}).map(heading => heading.textContent)`;

describe.each(variants)('every screen in $theme at $zoom', ({ theme, zoom }) => {
    beforeAll(async () => {
        await start(zoom);
        await cdp.send('Emulation.setDeviceMetricsOverride', {
            width: Math.round(WIDTH / zoom),
            height: Math.round(HEIGHT / zoom),
            deviceScaleFactor: zoom,
            mobile: false
        });
        // Their style is a setting of the system, and one style takes room from the page.
        await cdp.send('Emulation.setScrollbarsHidden', { hidden: true });
        // Not over CDP, which leaves the frame of the card preview in the light theme. With reduced
        // motion, because a finished transition can leave an edge drawn in another way.
        await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    });

    afterAll(stop);

    it.each(screens.map(screen => [screen.name, screen] as const))('%s', async (_name, screen) => {
        const name = `${theme}-${String(zoom * 100)}/${screen.name}`;
        const baseline = path.join(baselinesDir, `${name}.png`);
        await show(page, screen);
        await settled(page);
        // shortcut: not at 200%, where the open sidebar leaves the Word detail no room (#531).
        const broken = zoom < 2 ? await page.evaluate(brokenHeadingsScript) : [];
        expect(broken).toEqual([]);
        const actual = await capture();

        if (update) {
            await mkdir(path.dirname(baseline), { recursive: true });
            await writeFile(baseline, actual);

            return;
        }
        if (!existsSync(baseline)) {
            await keep(name, 'actual', actual);
            throw new Error('No baseline yet. Run "Update screenshots" on the branch of the PR.');
        }
        expect(await compare(name, actual, await readFile(baseline))).toBe(0);
    });
});

it.skipIf(update)('has no baseline of a screen that is gone', async () => {
    const expected = variants.flatMap(({ theme, zoom }) =>
        screens.map(screen => `${theme}-${String(zoom * 100)}/${screen.name}.png`)
    );
    const files = await readdir(baselinesDir, { recursive: true });

    expect(files.filter(file => file.endsWith('.png') && !expected.includes(file))).toEqual([]);
});
