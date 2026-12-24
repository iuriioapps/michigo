import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { type ElectronApplication, type Page, _electron as electron } from 'playwright';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { skipSetup } from './dictionary';

const desktopDir = fileURLToPath(new URL('..', import.meta.url));
// In Node, the electron package exports the path of its binary.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the package's main export is that path.
const electronPath = createRequire(import.meta.url)('electron') as string;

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
    // MICHIGO_DATA_DIR moves the log folder, which --user-data-dir does not.
    await skipSetup(dataDir);
    app = await electron.launch({
        args: [desktopDir, `--user-data-dir=${dataDir}`],
        cwd: desktopDir,
        env: { ...process.env, MICHIGO_DATA_DIR: dataDir }
    });
    window = await app.firstWindow();
});

afterAll(async () => {
    await app?.close();
    await rm(dataDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
});

describe('the built app', () => {
    it('opens the Projects screen', async () => {
        const heading = window.getByRole('heading', { level: 1, name: 'Projects' });

        // isVisible() checks once and does not wait, so on a slow runner it ran before the first render.
        await heading.waitFor();
        await expect(heading.isVisible()).resolves.toBe(true);
    });

    it('loads every asset its own Content Security Policy allows', async () => {
        const refused: string[] = [];
        const listen = (message: { text(): string }) => {
            if (message.text().includes('Content Security Policy')) {
                refused.push(message.text().slice(0, 200));
            }
        };

        let bundled: unknown;
        window.on('console', listen);
        try {
            await window.reload();
            await window.getByRole('heading', { level: 1, name: 'Projects' }).waitFor();
            // Draws a character from each font's smallest subsets, so every subset loads.
            // A string: the e2e project has no DOM types.
            await window.evaluate(`(async () => {
                const probe = document.createElement('div');
                probe.innerHTML = ['font-sans', 'font-display', 'font-mono', 'font-read', 'font-gothic']
                    .map(font => '<span class="' + font + '">Ѡ Ꙁ ₴ ẞ Ā 灯</span>')
                    .join('');
                document.body.append(probe);
                await document.fonts.ready;
                probe.remove();
            })()`);
            // The bundled font comes first in the reader and in titles, and its file loads.
            bundled =
                await window.evaluate(`['font-read', 'font-gothic', 'font-display'].map(font => {
                const probe = document.createElement('span');
                probe.className = font;
                document.body.append(probe);
                const [first] = getComputedStyle(probe).fontFamily.split(', ');
                probe.remove();
                const name = first.replaceAll('"', '');
                const loaded = [...document.fonts].some(
                    face => face.status === 'loaded' && face.family.replaceAll('"', '') === name
                );
                return name + (loaded ? '' : ' (not loaded)');
            })`);
        } finally {
            window.off('console', listen);
        }

        expect(refused).toEqual([]);
        expect(bundled).toEqual(['Noto Serif JP', 'Noto Sans JP', 'Lora']);
    });

    it('keeps its user data in the folder the test chose', async () => {
        const userData = await app.evaluate(({ app: electronApp }) =>
            electronApp.getPath('userData')
        );
        expect(userData).toBe(dataDir);
    });

    it('copies the versions and the end of its log for a bug report', async () => {
        // Kept apart from the real clipboard, which belongs to whoever runs the test.
        await app.evaluate(({ clipboard }) => {
            clipboard.writeText = async text => {
                Object.assign(globalThis, { copied: text });
            };
        });
        await window.getByRole('link', { name: 'Settings' }).click();
        await window.getByRole('link', { name: 'About' }).click();
        await window.getByRole('button', { name: 'Copy diagnostics' }).click();
        await window.getByText('Diagnostics copied').first().waitFor();

        const copied = await app.evaluate(() => String(Reflect.get(globalThis, 'copied')));

        expect(copied).toMatch(/^Michigo: \d.*\nSystem: .+\nElectron: \d/u);
        expect(copied).toContain('"event":"app.start"');
        expect(copied).not.toContain(dataDir);
        await window.getByRole('link', { name: 'Projects' }).first().click();
    });
});

// Records what main hands to the system browser, in place of opening it.
async function recordExternalOpens(): Promise<void> {
    await app.evaluate(({ shell }) => {
        const opened: string[] = [];
        Object.assign(globalThis, { externalOpens: opened });
        shell.openExternal = async url => {
            opened.push(url);
        };
    });
}

async function externalOpens(): Promise<string[]> {
    return app.evaluate(() => {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- recordExternalOpens set it.
        return [...(globalThis as unknown as { externalOpens: string[] }).externalOpens];
    });
}

describe('the window', () => {
    beforeAll(recordExternalOpens);

    it('opens no window of its own, and sends only https links to the system browser', async () => {
        // Strings: the e2e project has no DOM types.
        await window.evaluate(`
            window.open('https://example.org/help');
            window.open('http://example.org/plain');
            window.open('file:///etc/hosts');
        `);

        await vi.waitFor(async () => {
            expect(await externalOpens()).toContain('https://example.org/help');
        });
        expect(await externalOpens()).toEqual(['https://example.org/help']);
        expect(app.windows()).toHaveLength(1);
    });

    it('stays on its page when the page tries to navigate away', async () => {
        const page = window.url().replace(/#.*$/u, '');

        await window.evaluate(`location.href = 'https://example.org/away'`);

        await vi.waitFor(async () => {
            expect(await externalOpens()).toContain('https://example.org/away');
        });
        expect(window.url().replace(/#.*$/u, '')).toBe(page);
        await expect(window.getByRole('heading', { level: 1 }).isVisible()).resolves.toBe(true);
    });

    it('denies every permission a page can ask for', async () => {
        const states = await window.evaluate(`Promise.all(
            ['geolocation', 'notifications', 'camera', 'microphone'].map(
                async name => (await navigator.permissions.query({ name })).state
            )
        )`);

        expect(states).toEqual(['denied', 'denied', 'denied', 'denied']);
    });
});

describe('a second launch', () => {
    it('quits and leaves the running app to take focus', async () => {
        await app.evaluate(({ app: electronApp }) => {
            Object.assign(globalThis, { secondInstances: 0 });
            electronApp.on('second-instance', () => {
                // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- set just above.
                (globalThis as unknown as { secondInstances: number }).secondInstances += 1;
            });
        });

        // Playwright adds --no-sandbox on Linux for the first launch, so the second one does too.
        const sandbox = process.platform === 'linux' ? ['--no-sandbox'] : [];
        const second = spawn(electronPath, [...sandbox, desktopDir, `--user-data-dir=${dataDir}`], {
            cwd: desktopDir,
            stdio: ['ignore', 'ignore', 'pipe']
        });
        let stderr = '';
        second.stderr.on('data', (chunk: Buffer) => {
            stderr += chunk.toString();
        });
        const code = await new Promise<number | null>(resolve => {
            second.once('exit', resolve);
        });

        // stderr in the comparison, so a failed launch says why.
        expect({ code, stderr: code === 0 ? '' : stderr }).toEqual({ code: 0, stderr: '' });
        await vi.waitFor(async () => {
            expect(
                await app.evaluate(
                    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- set above.
                    () => (globalThis as unknown as { secondInstances: number }).secondInstances
                )
            ).toBe(1);
        });
        expect(app.windows()).toHaveLength(1);
    });
});
