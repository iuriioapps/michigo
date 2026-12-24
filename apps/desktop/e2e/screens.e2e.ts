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

import { skipSetup } from './dictionary';
import { screens } from './screens';
import { settled, show } from './show';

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
    await skipSetup(dataDir);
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
    await rm(dataDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
});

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
            await show(window, screen);
            await window.emulateMedia({ colorScheme: theme });
            // Colors fade over 100 ms; a capture mid-fade shows half-dark controls.
            await settled(window);
            await window.screenshot({ path: path.join(capturesDir, theme, `${screen.name}.png`) });
            expect(await seriousViolations()).toEqual([]);
            // Content fits its page: only a table's own box may scroll sideways.
            expect(await window.evaluate(sidewaysScrollers)).toEqual([]);
        }
    );
});
