import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { type Server, createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type AxeCore from 'axe-core';
import { type ElectronApplication, type Page, _electron as electron } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const desktopDir = fileURLToPath(new URL('..', import.meta.url));
const capturesDir = path.join(desktopDir, 'e2e/captures');
const axeSource = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

let app: ElectronApplication;
let window: Page;
let dataDir: string;
let axeScript: string;
let manifestHost: Server;

const manifestEntry = (id: string, title: string, kind: string, schema: string) => ({
    id,
    kind,
    schema,
    title,
    version: '1',
    urls: [`https://example.org/${id}`],
    size: 3_600_000,
    sha256: 'a'.repeat(64),
    license: 'CC BY-SA 4.0',
    credit: 'EDRDG'
});

// What the first start lists.
const manifest = {
    schemaVersion: 1,
    entries: [
        manifestEntry('jmdict', 'JMdict (English)', 'dictionary', 'yomitan-zip'),
        manifestEntry('pitch', 'UniDic Pitch dictionary', 'pitch', 'michigo-pitch-tsv')
    ]
};

interface Screen {
    /** The capture's file name. */
    name: string;
    /** The hash path the router opens. */
    path: string;
    /** Text of the level 1 heading that shows the page is ready. */
    heading: RegExp;
    /** What to open after the page is ready: a dialog, a panel or a popup. */
    open?: (page: Page) => Promise<void>;
}

// Every route on the fixture data, and the popups each screen is reviewed with.
const screens: Screen[] = [
    { name: 'projects', path: '/', heading: /^Projects$/u },
    {
        name: 'projects-new-project',
        path: '/',
        heading: /^Projects$/u,
        open: async page => {
            await page
                .getByRole('main')
                .getByRole('button', { name: 'New Project', exact: true })
                .first()
                .click();
            await page.getByRole('dialog').waitFor();
        }
    },
    { name: 'project-sources', path: '/projects/hoshi/sources', heading: /星降る森の旅人/u },
    {
        name: 'project-sources-import',
        path: '/projects/hoshi/sources',
        heading: /星降る森の旅人/u,
        open: async page => {
            await page
                .getByRole('main')
                .getByRole('button', { name: 'Import', exact: true })
                .click();
            await page.getByRole('dialog').waitFor();
        }
    },
    { name: 'project-words', path: '/projects/hoshi/words', heading: /星降る森の旅人/u },
    {
        name: 'project-words-detail',
        path: '/projects/hoshi/words',
        heading: /星降る森の旅人/u,
        open: async page => {
            await page.getByRole('button', { name: '魔法', exact: true }).click();
            await page.getByRole('dialog').waitFor();
        }
    },
    { name: 'project-grammar', path: '/projects/hoshi/grammar', heading: /星降る森の旅人/u },
    { name: 'project-lists', path: '/projects/hoshi/lists/magic', heading: /星降る森の旅人/u },
    { name: 'project-settings', path: '/projects/hoshi/settings', heading: /星降る森の旅人/u },
    { name: 'reader-prose', path: '/projects/hoshi/sources/notes-1', heading: /旅のメモ/u },
    {
        name: 'reader-prose-options',
        path: '/projects/hoshi/sources/notes-1',
        heading: /旅のメモ/u,
        open: async page => {
            await page
                .getByRole('main')
                .getByRole('button', { name: 'Reading options', exact: true })
                .click();
            await page.getByRole('dialog').waitFor();
        }
    },
    { name: 'reader-lines', path: '/projects/hoshi/sources/s1e01', heading: /第1話/u },
    { name: 'source-words', path: '/projects/hoshi/sources/notes-1/words', heading: /旅のメモ/u },
    {
        name: 'source-grammar',
        path: '/projects/hoshi/sources/notes-1/grammar',
        heading: /旅のメモ/u
    },
    { name: 'word-bank', path: '/words', heading: /^Word Bank$/u },
    {
        name: 'word-bank-add-word',
        path: '/words',
        heading: /^Word Bank$/u,
        open: async page => {
            await page
                .getByRole('main')
                .getByRole('button', { name: 'Add word', exact: true })
                .click();
            await page.getByRole('dialog').waitFor();
        }
    },
    { name: 'word-lists', path: '/lists/cooking', heading: /^Word Lists$/u },
    { name: 'card-queue', path: '/queue', heading: /^Card Queue$/u },
    { name: 'search', path: '/search?q=魔法', heading: /^Search: 魔法$/u },
    { name: 'search-empty', path: '/search?q=ぬるぽ', heading: /^Search: ぬるぽ$/u },
    { name: 'settings-general', path: '/settings/general', heading: /^Settings$/u },
    { name: 'settings-reference', path: '/settings/reference', heading: /^Settings$/u },
    { name: 'settings-backup', path: '/settings/backup', heading: /^Settings$/u },
    { name: 'settings-audio', path: '/settings/audio', heading: /^Settings$/u },
    { name: 'settings-anki', path: '/settings/anki', heading: /^Settings$/u },
    { name: 'settings-about', path: '/settings/about', heading: /^Settings$/u },
    {
        name: 'setup',
        path: '/setup',
        heading: /Set up Michigo/u,
        open: async page => {
            await page.getByText('JMdict (English)').waitFor();
        }
    },
    { name: 'not-found', path: '/no-such-page', heading: /Page not found/u }
];

beforeAll(async () => {
    if (!existsSync(path.join(desktopDir, 'dist-electron/main.js'))) {
        throw new Error('Run `pnpm build` before the end-to-end tests.');
    }
    dataDir = await realpath(await mkdtemp(path.join(tmpdir(), 'michigo-e2e-')));
    manifestHost = createServer((_request, response) => {
        response.end(JSON.stringify(manifest));
    });
    await new Promise<void>(resolve => {
        manifestHost.listen(0, '127.0.0.1', resolve);
    });
    const { port } = Object(manifestHost.address());
    app = await electron.launch({
        args: [desktopDir, `--user-data-dir=${dataDir}`],
        cwd: desktopDir,
        env: {
            ...process.env,
            MICHIGO_DATA_DIR: dataDir,
            MICHIGO_MANIFEST_URL: `http://127.0.0.1:${String(port)}/`
        }
    });
    window = await app.firstWindow();
    axeScript = await readFile(axeSource, 'utf8');
    await rm(capturesDir, { recursive: true, force: true });
    await mkdir(path.join(capturesDir, 'light'), { recursive: true });
    await mkdir(path.join(capturesDir, 'dark'), { recursive: true });
});

afterAll(async () => {
    await app?.close();
    manifestHost?.close();
    await rm(dataDir, { recursive: true, force: true });
});

async function show(screen: Screen) {
    // A fresh load per screen, so one screen's view state and popups never leak into the next.
    await window.goto(`${window.url().split('#')[0] ?? ''}#${screen.path}`);
    // Playwright's reload, not location.reload(): after the page's own reload it waits for a navigation that never ends.
    await window.reload();
    await window.getByRole('heading', { level: 1, name: screen.heading }).waitFor();
    await screen.open?.(window);
    await settled();
}

// Two frames for a transition to start, then until each one ends; a spinner never does.
// A string: the e2e project has no DOM types.
const settledScript = `(async () => {
    for (let frame = 0; frame < 2; frame++) {
        await new Promise(resolve => requestAnimationFrame(resolve));
    }
    await Promise.all(
        document
            .getAnimations()
            .filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity)
            .map(animation => animation.finished.catch(() => undefined))
    );
})()`;

/** Waits until the transitions end, so the capture and axe see the colors at rest. */
async function settled() {
    await window.evaluate(settledScript);
}

async function seriousViolations(): Promise<string[]> {
    // evaluate() runs over the DevTools protocol, which the page's CSP does not block.
    await window.evaluate(axeScript);

    return window.evaluate(async () => {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the axe-core source evaluated above sets this global.
        const { axe } = globalThis as unknown as { axe: typeof AxeCore };
        const { violations } = await axe.run({ resultTypes: ['violations'] });

        return violations
            .filter(violation => violation.impact === 'serious' || violation.impact === 'critical')
            .flatMap(violation =>
                violation.nodes.map(node => `${violation.id}: ${node.target.join(' ')}`)
            );
    });
}

// Each box that scrolls sideways, other than the box of a table that scrolls on purpose.
const sidewaysScrollers = `[...document.querySelectorAll('*')]
    .filter(box => box.scrollWidth > box.clientWidth && /auto|scroll/.test(getComputedStyle(box).overflowX))
    .filter(box => box.querySelector(':scope > table') === null)
    .map(box => box.className.toString())`;

describe.each(['light', 'dark'] as const)('every screen in %s', theme => {
    it.each(screens.map(screen => [screen.name, screen] as const))(
        '%s has no serious axe violations and is captured',
        async (_name, screen) => {
            await show(screen);
            await window.emulateMedia({ colorScheme: theme });
            // Colors fade over 100 ms; a capture mid-fade shows half-dark controls.
            await settled();
            await window.screenshot({ path: path.join(capturesDir, theme, `${screen.name}.png`) });
            expect(await seriousViolations()).toEqual([]);
            // Content fits its page: only a table's own box may scroll sideways.
            expect(await window.evaluate(sidewaysScrollers)).toEqual([]);
        }
    );
});
