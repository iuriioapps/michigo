import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import pixelmatch from 'pixelmatch';
import { type Browser, type CDPSession, type Page, chromium } from 'playwright';
import { PNG } from 'pngjs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import desktopPackage from '../package.json';
import { screens } from './screens';
import { settled, show } from './show';

// Fonts render in another way on each machine, so only the macOS runner of CI makes the baselines.
// "Update screenshots" commits them. A local run shows differences and proves nothing.
const desktopDir = fileURLToPath(new URL('..', import.meta.url));
const baselinesDir = path.join(desktopDir, 'e2e/baselines');
const outputDir = path.join(desktopDir, 'e2e/visual-output');
const update = process.env['UPDATE_SCREENSHOTS'] === '1';

// One place, because the settings show it.
const dataDir = '/tmp/michigo-visual';
const macFolder = process.arch === 'arm64' ? 'mac-arm64' : 'mac';
const binary = path.join(
    desktopDir,
    `release/${desktopPackage.version}/${macFolder}/Michigo.app/Contents/MacOS/Michigo`
);

// The window that the app opens with. Page zoom makes it smaller in CSS pixels, as in the View menu.
const WIDTH = 1100;
const HEIGHT = 750;
const variants = [
    ...[1, 1.25, 1.5, 2].map(zoom => ({ theme: 'light', zoom })),
    { theme: 'dark', zoom: 1 }
] as const;

let app: ChildProcess;
let browser: Browser;
let page: Page;
let cdp: CDPSession;

beforeAll(async () => {
    if (!existsSync(binary)) {
        throw new Error('Package the app for this Mac before the visual test.');
    }
    await rm(outputDir, { recursive: true, force: true });
});

/** Starts the app on an empty data folder. */
async function start(scale: number): Promise<void> {
    await rm(dataDir, { recursive: true, force: true });
    app = spawn(
        binary,
        [
            `--user-data-dir=${dataDir}/user`,
            '--remote-debugging-port=0',
            // With another scale than the emulated one, a page can stay blurred.
            `--force-device-scale-factor=${String(scale)}`,
            '--force-color-profile=srgb',
            // Both make the edge of a curve depend on what was drawn before, or on the machine.
            '--disable-gpu',
            '--disable-partial-raster',
            // Nothing answers there: no screen may depend on what a host sends today.
            '--proxy-server=127.0.0.1:1'
        ],
        { env: { ...process.env, MICHIGO_DATA_DIR: dataDir }, stdio: 'ignore' }
    );
    const port = await vi.waitFor(
        async () => (await readFile(`${dataDir}/user/DevToolsActivePort`, 'utf8')).split('\n')[0],
        { timeout: 30_000, interval: 100 }
    );
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${String(port)}`);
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
    if (app?.exitCode === null) {
        app.kill();
        await once(app, 'exit');
    }
    await rm(dataDir, { recursive: true, force: true });
}

// A caret blinks and a spinner turns, so both stop. A string: the e2e project has no DOM types.
const stillScript = `(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('* { caret-color: transparent !important; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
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
        const file = path.join(outputDir, name);
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(`${file}.actual.png`, actual);
        await writeFile(`${file}.expected.png`, expected);
        await writeFile(`${file}.diff.png`, PNG.sync.write(diff));
    }

    return pixels;
}

describe.each(variants)('every screen in $theme at $zoom', ({ theme, zoom }) => {
    beforeAll(async () => {
        await start(zoom);
        await cdp.send('Emulation.setDeviceMetricsOverride', {
            width: Math.round(WIDTH / zoom),
            height: Math.round(HEIGHT / zoom),
            deviceScaleFactor: zoom,
            mobile: false
        });
        await cdp.send('Emulation.setEmulatedMedia', {
            features: [
                { name: 'prefers-color-scheme', value: theme },
                // A finished transition can leave an edge drawn in another way.
                { name: 'prefers-reduced-motion', value: 'reduce' }
            ]
        });
    });

    afterAll(stop);

    it.each(screens.map(screen => [screen.name, screen] as const))('%s', async (_name, screen) => {
        const name = `${theme}-${String(zoom * 100)}/${screen.name}`;
        const baseline = path.join(baselinesDir, `${name}.png`);
        await show(page, screen);
        await settled(page);
        const actual = await capture();

        if (update) {
            await mkdir(path.dirname(baseline), { recursive: true });
            await writeFile(baseline, actual);

            return;
        }
        expect(await compare(name, actual, await readFile(baseline))).toBe(0);
    });
});
