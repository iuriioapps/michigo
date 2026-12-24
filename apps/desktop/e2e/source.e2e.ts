import { mkdtemp, readdir, rm, symlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TOKENIZER_BUILD } from '@michigo/tokenizer';
import { _electron as electron } from 'playwright';
import { expect, it } from 'vitest';

import { skipSetup } from './dictionary';

const desktopDir = fileURLToPath(new URL('..', import.meta.url));
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the package's main export is the path of its binary.
const electronPath = createRequire(import.meta.url)('electron') as string;
const aozora = fileURLToPath(
    new URL('../../../packages/source/src/text/fixtures/aozora.shift-jis.txt', import.meta.url)
);
const dictionary = process.env['MICHIGO_TOKENIZER_DICT'] ?? '';
if (process.env['CI'] !== undefined && dictionary === '') {
    throw new Error('CI must run this with the real dictionary: set MICHIGO_TOKENIZER_DICT.');
}

const launch = (dir: string) =>
    electron.launch({
        executablePath: electronPath,
        args: [desktopDir, `--user-data-dir=${path.join(dir, 'user')}`],
        env: { ...process.env, MICHIGO_DATA_DIR: dir }
    });

// The one test of the whole way: the window, main, the tokenizer process and the storage worker.
it.skipIf(dictionary === '')('keeps a pasted Source and a Known word after a restart', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-source-'));
    // Setup takes only a real folder for installed, so the files are linked, not the folder.
    await skipSetup(dir);
    for (const name of await readdir(dictionary)) {
        await symlink(
            path.join(dictionary, name),
            path.join(dir, 'tokenizer', TOKENIZER_BUILD.name, name)
        );
    }
    let app = await launch(dir);

    try {
        let page = await app.firstWindow();
        await page.getByRole('main').getByRole('button', { name: 'New Project' }).first().click();
        await page.getByRole('textbox', { name: 'Name' }).fill('Lantern Street');
        await page.keyboard.press('Enter');
        const project = () => page.getByRole('main').getByRole('link', { name: /Lantern Street/u });
        await project().click();
        await page.getByRole('heading', { name: 'No Sources yet' }).waitFor();

        const paste = async (text: string) => {
            await page.getByRole('button', { name: 'Import', exact: true }).click();
            await page.getByRole('button', { name: 'Paste text' }).click();
            await page.getByRole('textbox', { name: 'Text', exact: true }).fill(text);
            await page.getByRole('button', { name: 'Add Source' }).click();
        };
        await paste('Only English');
        await page.getByText('Michigo found no Japanese in this text.').waitFor();
        await page.getByRole('button', { name: 'Cancel' }).click();
        // The path comes from the preload, so only the real app shows that a file arrives.
        await page.getByRole('button', { name: 'Import', exact: true }).click();
        await page.getByLabel('Choose files').setInputFiles(aozora);
        await page.getByRole('link', { name: 'aozora.shift-jis' }).waitFor();
        await paste('朝の市場\nリンゴを買った。林檎は赤い。');
        await page.getByRole('link', { name: '朝の市場' }).click();
        // リンゴ and 林檎 are one word, so Known holds for both.
        const apples = () =>
            Promise.all(
                ['リンゴ', '林檎'].map(async name =>
                    page.getByRole('button', { name }).getAttribute('aria-description')
                )
            );
        await expect.poll(apples).toEqual(['Unknown', 'Unknown']);
        await page.getByRole('button', { name: 'リンゴ' }).focus();
        await page.keyboard.press('k');
        await expect.poll(apples).toEqual([null, null]);
        // 2 of the 10 words.
        await page.getByRole('button', { name: /^20\.0% Coverage/ }).waitFor();

        await app.close();
        app = await launch(dir);
        page = await app.firstWindow();
        await project().click();

        await page.getByRole('link', { name: '朝の市場' }).waitFor();
        await expect(page.getByRole('link', { name: 'Only English' }).count()).resolves.toBe(0);
        await page.getByRole('link', { name: '朝の市場' }).click();
        await expect.poll(apples).toEqual([null, null]);

        // An invented name is no word until the learner makes it one, and then it is one in each Source.
        await page.getByRole('main').getByRole('link', { name: 'Lantern Street' }).click();
        await paste('一話\nミルティアは歩く。');
        await page.getByRole('link', { name: '一話' }).waitFor();
        await paste('二話\nミルティアが笑う。');
        await page.getByRole('link', { name: '二話' }).waitFor();
        await page.getByRole('link', { name: 'Words', exact: true }).click();
        await page.getByRole('button', { name: 'ミルティア', exact: true }).click();
        await page.getByRole('button', { name: 'Promote to word' }).click();
        const question = page.getByRole('dialog', { name: 'Promote ミルティア to a word?' });
        await question.getByRole('button', { name: 'Promote to word' }).click();
        await page.getByText('Promoted word').waitFor();
        // In this window the panel lies over the switches.
        await page.keyboard.press('Escape');
        // Its row has a switch once both Sources are read again.
        await page.getByRole('switch', { name: /ミルティア/ }).click();
        await page.getByRole('link', { name: 'Sources', exact: true }).click();
        await page.getByRole('link', { name: '二話' }).click();
        await page.getByRole('button', { name: 'ミルティア' }).click();
        await page.getByRole('switch', { name: 'Known', checked: true }).waitFor();
        await page.keyboard.press('Escape');

        // A run of words becomes one, and the text is read again with it.
        await page.getByRole('button', { name: 'ミルティア' }).focus();
        await page.keyboard.press('Shift+ArrowRight');
        const compound = page.getByRole('dialog', { name: 'Make a Compound' });
        await compound.waitFor();
        await page.keyboard.press('Enter');
        await expect.poll(() => compound.getByRole('textbox').inputValue()).toBe('ミルティアが');
        await page.keyboard.press('Enter');
        await page.getByRole('button', { name: 'ミルティアが', exact: true }).click();
        await page.getByText('Compound', { exact: true }).waitFor();
        // Without the Compound, the text counts as its parts again.
        await page.getByRole('button', { name: 'Delete Compound' }).click();
        await page
            .getByRole('alertdialog')
            .getByRole('button', { name: 'Delete Compound' })
            .click();
        await page.getByRole('button', { name: 'ミルティア', exact: true }).waitFor();

        // The Word Bank takes the words of a text without a Source, in their dictionary form.
        await page.getByRole('link', { name: 'Word Bank' }).click();
        await page.getByRole('button', { name: 'Add word' }).click();
        await page.getByRole('textbox', { name: 'Word or text' }).fill('冒険を探した');
        await page.getByRole('button', { name: 'Add 2 words' }).click();
        await page.getByText('Added 2 words').waitFor();
        await page.getByRole('button', { name: 'Search this table' }).click();
        await page.getByRole('textbox', { name: 'Search this table' }).fill('さがす');
        await page.getByRole('button', { name: '探す', exact: true }).waitFor();
    } finally {
        await app.close();
        await rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    }
});
