import { existsSync } from 'node:fs';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type AxeCore from 'axe-core';
import { type ElectronApplication, type Page, _electron as electron } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const desktopDir = fileURLToPath(new URL('..', import.meta.url));
const axeSource = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

let app: ElectronApplication;
let window: Page;
let dataDir: string;

beforeAll(async () => {
    if (!existsSync(path.join(desktopDir, 'dist-electron/main.js'))) {
        throw new Error('Run `pnpm build` before the end-to-end tests.');
    }
    // realpath: on macOS the temp folder is behind the /var symlink, and Electron reports the real path.
    dataDir = await realpath(await mkdtemp(path.join(tmpdir(), 'michigo-e2e-')));
    // The folder, not dist-electron/main.js, so the app keeps its name from package.json.
    // --user-data-dir moves userData and the single-instance lock, so a running copy of
    // the app does not block the test.
    // shortcut: the log folder does not move with it, so local runs append to the real log, until #137 adds MICHIGO_DATA_DIR.
    app = await electron.launch({
        args: [desktopDir, `--user-data-dir=${dataDir}`],
        cwd: desktopDir
    });
    window = await app.firstWindow();
});

afterAll(async () => {
    await app?.close();
    await rm(dataDir, { recursive: true, force: true });
});

describe('the built app', () => {
    it('opens the Projects screen', async () => {
        const heading = window.getByRole('heading', { level: 1, name: 'Projects' });

        // isVisible() checks once and does not wait, so on a slow runner it ran before the first render.
        await heading.waitFor();
        await expect(heading.isVisible()).resolves.toBe(true);
    });

    it('keeps its user data in the folder the test chose', async () => {
        const userData = await app.evaluate(({ app: electronApp }) =>
            electronApp.getPath('userData')
        );
        expect(userData).toBe(dataDir);
    });

    it('has no serious or critical axe violations, contrast included', async () => {
        // evaluate() runs over the DevTools protocol, which the page's CSP does not block.
        await window.evaluate(await readFile(axeSource, 'utf8'));
        const violations = await window.evaluate(async () => {
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the axe-core source evaluated above sets this global.
            const { axe } = globalThis as unknown as { axe: typeof AxeCore };
            const { violations: found } = await axe.run({ resultTypes: ['violations'] });

            return found
                .filter(
                    violation => violation.impact === 'serious' || violation.impact === 'critical'
                )
                .flatMap(violation =>
                    violation.nodes.map(node => `${violation.id}: ${node.target.join(' ')}`)
                );
        });
        expect(violations).toEqual([]);
    });
});
