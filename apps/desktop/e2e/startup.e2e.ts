import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import { type ElectronApplication, type Page, _electron as electron } from 'playwright';
import { describe, expect, it as base, onTestFinished } from 'vitest';

import { skipSetup } from './dictionary';

const desktopDir = fileURLToPath(new URL('..', import.meta.url));

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('root', async ({}, { onCleanup }) => {
    const dir = await realpath(await mkdtemp(path.join(tmpdir(), 'michigo-startup-')));
    onCleanup(() => rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));

    return dir;
});

// Each instance has user data of its own, so the single-instance lock lets both run.
async function launch(
    root: string,
    instance: string
): Promise<{ app: ElectronApplication; page: Page }> {
    await skipSetup(path.join(root, 'data'));
    const app = await electron.launch({
        args: [desktopDir, `--user-data-dir=${path.join(root, instance)}`],
        cwd: desktopDir,
        // Playwright reports a light system to the page otherwise, whatever theme the app sets.
        colorScheme: null,
        env: { ...process.env, MICHIGO_DATA_DIR: path.join(root, 'data') }
    });
    onTestFinished(() => app.close());

    return { app, page: await app.firstWindow() };
}

const windowColors = (app: ElectronApplication) =>
    app.evaluate(({ BrowserWindow, nativeTheme }) => [
        nativeTheme.themeSource,
        BrowserWindow.getAllWindows()[0]?.getBackgroundColor().toLowerCase()
    ]);

describe('the start of the app', () => {
    it('keeps the data and the logs in MICHIGO_DATA_DIR', async ({ root }) => {
        const { app, page } = await launch(root, 'one');
        await page.getByRole('heading', { level: 1, name: 'Projects' }).waitFor();
        await app.close();

        using db = new DatabaseSync(path.join(root, 'data/michigo.db'), { readOnly: true });
        expect(db.prepare('SELECT count(*) AS count FROM projects').get()).toEqual({ count: 0 });
        const log = await readFile(path.join(root, 'data/logs/michigo.log'), 'utf8');
        expect(log).toContain('"process":"storage"');
    });

    it('keeps a Project across a restart, and one deleted stays gone', async ({ root }) => {
        const first = await launch(root, 'one');
        const main = first.page.getByRole('main');
        await main.getByRole('button', { name: 'New Project' }).first().click();
        await first.page.getByLabel('Name').fill('風の図書館');
        await first.page.getByRole('button', { name: 'Create' }).click();
        await main.getByRole('link', { name: '風の図書館' }).waitFor();
        await main.getByRole('link', { name: '風の図書館' }).click();
        await first.page.getByText('No Sources yet').waitFor();
        await first.app.close();

        const { page } = await launch(root, 'one');

        const card = page.getByRole('main').getByRole('link', { name: '風の図書館' });
        await card.waitFor();
        await expect(card.isVisible()).resolves.toBe(true);

        await card.click();
        await page.getByRole('link', { name: 'Settings', exact: true }).last().click();
        await page.getByLabel('Name', { exact: true }).fill('風の町');
        await page.keyboard.press('Enter');
        await page.getByRole('heading', { level: 1, name: '風の町' }).waitFor();
        await page.getByRole('button', { name: 'Delete Project' }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Delete Project' }).click();
        await page.getByRole('heading', { level: 2, name: 'No Projects yet' }).waitFor();
        await page.reload();
        await page.getByRole('heading', { level: 2, name: 'No Projects yet' }).waitFor();
    });

    it('applies a theme at once and keeps it across a restart', async ({ root }) => {
        const first = await launch(root, 'one');
        await first.page.getByRole('link', { name: 'Settings' }).click();
        const isDark = "matchMedia('(prefers-color-scheme: dark)').matches";
        for (const [name, dark] of [
            ['Light', false],
            ['Dark', true]
        ] as const) {
            await first.page.getByText(name, { exact: true }).click();
            await expect.poll(() => first.page.evaluate(isDark)).toBe(dark);
        }
        await expect(windowColors(first.app)).resolves.toEqual(['dark', '#04070f']);
        await first.app.close();

        const { app, page } = await launch(root, 'one');

        await expect(page.evaluate(isDark)).resolves.toBe(true);
        await expect(windowColors(app)).resolves.toEqual(['dark', '#04070f']);
        await expect(
            page.evaluate('getComputedStyle(document.body).backgroundColor')
        ).resolves.toBe('oklch(0.13 0.02 265)');
        // A light reader color set stays light inside the dark app.
        await expect(
            page.evaluate(`(() => {
                const box = document.createElement('div');
                box.className = 'light bg-base';
                document.body.append(box);
                return getComputedStyle(box).backgroundColor;
            })()`)
        ).resolves.toBe('oklch(0.995 0.003 265)');
    });

    it('says so when another process has the database, and opens it on Retry', async ({ root }) => {
        const first = await launch(root, 'one');
        await first.page.getByRole('link', { name: 'Settings' }).click();
        await first.page.getByText('Dark', { exact: true }).click();
        const isDark = "matchMedia('(prefers-color-scheme: dark)').matches";
        await expect.poll(() => first.page.evaluate(isDark)).toBe(true);
        const { page } = await launch(root, 'two');

        await page.getByRole('heading', { name: 'Another process is using' }).waitFor();
        await first.app.close();
        await page.getByRole('button', { name: 'Retry' }).click();

        const heading = page.getByRole('heading', { level: 1, name: 'Projects' });
        await heading.waitFor();
        await expect(heading.isVisible()).resolves.toBe(true);
        // The theme came with the database.
        await expect.poll(() => page.evaluate(isDark)).toBe(true);
    });

    it('opens nothing when a newer Michigo saved the data', async ({ root }) => {
        const { app, page } = await launch(root, 'one');
        await page.getByRole('heading', { level: 1, name: 'Projects' }).waitFor();
        await app.close();
        using db = new DatabaseSync(path.join(root, 'data/michigo.db'));
        db.exec('PRAGMA user_version = 9999');
        db.close();

        const newer = await launch(root, 'one');

        const heading = newer.page.getByRole('heading', { level: 1, name: 'Update Michigo' });
        await heading.waitFor();
        await expect(heading.isVisible()).resolves.toBe(true);
    });
});
