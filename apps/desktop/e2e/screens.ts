import type { Page } from 'playwright';

export interface Screen {
    /** The capture's file name. */
    name: string;
    /** The hash path the router opens. */
    path: string;
    /** Text of the level 1 heading that shows the page is ready. */
    heading: RegExp;
    /** What to open after the page is ready: a dialog, a panel or a popup. */
    open?: (page: Page) => Promise<void>;
}

type PopupRole = 'dialog' | 'alertdialog' | 'menu' | 'listbox';

/** Clicks each control in turn, a button by default, and waits for the popup that the last one opens. */
function opens(role: PopupRole, ...names: (string | RegExp)[]) {
    return async (page: Page) => {
        for (const name of names) {
            const exact = { name, exact: true };
            await page
                .locator('main, [role=dialog], [role=menu]')
                .getByRole('button', exact)
                .or(page.getByRole('menuitem', exact))
                .or(page.getByRole('combobox', exact))
                .first()
                .click();
        }
        await page.getByRole(role).last().waitFor();
    };
}

/** Opens a menu, and then the submenu of an item by key, because it closes when the pointer leaves. */
function opensSubmenu(menu: string, item: string) {
    return async (page: Page) => {
        await opens('menu', menu)(page);
        await page.mouse.move(0, 0);
        await page.getByRole('menuitem', { name: item, exact: true }).press('ArrowRight');
        await page.getByRole('menu').nth(1).waitFor();
    };
}

/** Shows the end of a page that is longer than the window. */
async function scrollsToEnd(page: Page) {
    await page.evaluate("document.querySelector('main .overflow-y-auto').scrollTo(0, 100000)");
}

const hoshi = /星降る森の旅人/u;
const notes = /旅のメモ/u;
const settings = /^Settings$/u;

/**
 * Every route on the fixture data, and the popups each screen is reviewed with. A new route or popup
 * gets a row here, and so an axe check, a capture and its screenshot baselines.
 */
export const screens: Screen[] = [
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
    { name: 'project-sources', path: '/projects/hoshi/sources', heading: hoshi },
    {
        name: 'project-sources-import',
        path: '/projects/hoshi/sources',
        heading: hoshi,
        open: async page => {
            await page
                .getByRole('main')
                .getByRole('button', { name: 'Import', exact: true })
                .click();
            await page.getByRole('dialog').waitFor();
        }
    },
    {
        name: 'project-sources-paste',
        path: '/projects/hoshi/sources',
        heading: hoshi,
        open: async page => {
            await page
                .getByRole('main')
                .getByRole('button', { name: 'Import', exact: true })
                .click();
            await page.getByRole('button', { name: 'Paste text' }).click();
            await page.getByRole('textbox', { name: 'Text', exact: true }).waitFor();
        }
    },
    { name: 'project-words', path: '/projects/hoshi/words', heading: hoshi },
    {
        name: 'project-words-detail',
        path: '/projects/hoshi/words',
        heading: hoshi,
        open: async page => {
            await page.getByRole('button', { name: '魔法', exact: true }).click();
            await page.getByRole('dialog').waitFor();
        }
    },
    { name: 'project-grammar', path: '/projects/hoshi/grammar', heading: hoshi },
    { name: 'project-lists', path: '/projects/hoshi/lists/magic', heading: hoshi },
    { name: 'project-settings', path: '/projects/hoshi/settings', heading: hoshi },
    { name: 'reader-prose', path: '/projects/hoshi/sources/notes-1', heading: notes },
    {
        name: 'reader-prose-options',
        path: '/projects/hoshi/sources/notes-1',
        heading: notes,
        open: async page => {
            await page
                .getByRole('main')
                .getByRole('button', { name: 'Reading options', exact: true })
                .click();
            await page.getByRole('dialog').waitFor();
        }
    },
    { name: 'reader-lines', path: '/projects/hoshi/sources/s1e01', heading: /第1話/u },
    { name: 'source-words', path: '/projects/hoshi/sources/notes-1/words', heading: notes },
    {
        name: 'source-grammar',
        path: '/projects/hoshi/sources/notes-1/grammar',
        heading: notes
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
    { name: 'settings-general', path: '/settings/general', heading: settings },
    { name: 'settings-reference', path: '/settings/reference', heading: settings },
    { name: 'settings-backup', path: '/settings/backup', heading: settings },
    { name: 'settings-audio', path: '/settings/audio', heading: settings },
    { name: 'settings-anki', path: '/settings/anki', heading: settings },
    { name: 'settings-about', path: '/settings/about', heading: settings },
    {
        name: 'setup',
        path: '/setup',
        heading: /Set up Michigo/u,
        open: async page => {
            // A packaged app lists what its own copy of the Manifest has.
            await page.getByText('Reading the Manifest').waitFor({ state: 'hidden' });
        }
    },
    {
        name: 'project-coverage',
        path: '/projects/hoshi/sources',
        heading: hoshi,
        open: opens('dialog', /^87\.4% Coverage/u)
    },
    {
        name: 'project-sources-menu',
        path: '/projects/hoshi/sources',
        heading: hoshi,
        open: opens('menu', 'Menu for 第1話 長い旅のあと')
    },
    {
        name: 'project-sources-rename',
        path: '/projects/hoshi/sources',
        heading: hoshi,
        open: opens('dialog', 'Menu for 第1話 長い旅のあと', 'Rename')
    },
    {
        name: 'project-sources-delete',
        path: '/projects/hoshi/sources',
        heading: hoshi,
        open: opens('alertdialog', 'Menu for 第1話 長い旅のあと', 'Delete')
    },
    {
        name: 'project-sources-group-menu',
        path: '/projects/hoshi/sources',
        heading: hoshi,
        open: opens('menu', 'Menu for Season 1')
    },
    {
        name: 'project-sources-group-delete',
        path: '/projects/hoshi/sources',
        heading: hoshi,
        open: opens('alertdialog', 'Menu for Season 1', 'Delete group')
    },
    {
        name: 'project-sources-new-group',
        path: '/projects/hoshi/sources',
        heading: hoshi,
        open: opens('dialog', 'New group')
    },
    {
        name: 'project-words-scope',
        path: '/projects/hoshi/words',
        heading: hoshi,
        open: opens('menu', /^Scope/u)
    },
    {
        name: 'project-words-filter',
        path: '/projects/hoshi/words',
        heading: hoshi,
        open: opens('menu', 'Filter')
    },
    {
        name: 'project-words-filter-level',
        path: '/projects/hoshi/words',
        heading: hoshi,
        open: opens('menu', 'Filter', 'JLPT level')
    },
    {
        name: 'project-words-filter-rank',
        path: '/projects/hoshi/words',
        heading: hoshi,
        open: opens('dialog', 'Filter', 'Frequency rank')
    },
    {
        name: 'project-words-detail-list',
        path: '/projects/hoshi/words',
        heading: hoshi,
        open: opens('menu', '魔法', 'Add to Word List')
    },
    {
        name: 'project-words-detail-more',
        path: '/projects/hoshi/words',
        heading: hoshi,
        open: opens('menu', '魔法', 'More')
    },
    {
        name: 'project-words-selection-list',
        path: '/projects/hoshi/words',
        heading: hoshi,
        open: opens('menu', /^Select all/u, 'Add to Word List')
    },
    {
        name: 'project-lists-new',
        path: '/projects/hoshi/lists/magic',
        heading: hoshi,
        open: opens('dialog', 'New list')
    },
    {
        name: 'project-lists-rename',
        path: '/projects/hoshi/lists/magic',
        heading: hoshi,
        open: opens('dialog', 'Rename')
    },
    {
        name: 'project-lists-delete',
        path: '/projects/hoshi/lists/magic',
        heading: hoshi,
        open: opens('alertdialog', 'Delete list')
    },
    {
        name: 'project-settings-delete',
        path: '/projects/hoshi/settings',
        heading: hoshi,
        open: opens('alertdialog', 'Delete Project')
    },
    {
        name: 'source-menu',
        path: '/projects/hoshi/sources/notes-1',
        heading: notes,
        open: opens('menu', 'Source menu')
    },
    {
        name: 'source-rename',
        path: '/projects/hoshi/sources/notes-1',
        heading: notes,
        open: opens('dialog', 'Source menu', 'Rename')
    },
    {
        name: 'source-delete',
        path: '/projects/hoshi/sources/notes-1',
        heading: notes,
        open: opens('alertdialog', 'Source menu', 'Delete Source')
    },
    {
        name: 'word-bank-anki-update',
        path: '/words',
        heading: /^Word Bank$/u,
        open: opens('dialog', 'Update from Anki')
    },
    {
        name: 'word-bank-import',
        path: '/words',
        heading: /^Word Bank$/u,
        open: opens('dialog', 'Import CSV')
    },
    {
        name: 'word-bank-delete',
        path: '/words',
        heading: /^Word Bank$/u,
        open: opens('alertdialog', /^Select all/u, 'Delete')
    },
    {
        name: 'word-lists-new',
        path: '/lists/cooking',
        heading: /^Word Lists$/u,
        open: opens('dialog', 'New Word List')
    },
    {
        name: 'card-queue-format',
        path: '/queue',
        heading: /^Card Queue$/u,
        open: opens('menu', 'Card format')
    },
    {
        name: 'card-queue-preview',
        path: '/queue',
        heading: /^Card Queue$/u,
        open: async page => {
            await page.getByRole('button', { name: '魔法使い', exact: true }).click();
            // Beside the table in a wide window, and a dialog over it in a small one.
            await page.getByText('Card preview', { exact: true }).waitFor();
        }
    },
    {
        name: 'card-queue-send',
        path: '/queue',
        heading: /^Card Queue$/u,
        open: async page => {
            await opens('dialog', /^Send all/u)(page);
            // The result, because the progress is never the same twice.
            await page.getByRole('button', { name: 'Close', exact: true }).waitFor();
        }
    },
    {
        name: 'search-detail',
        path: '/search?q=魔法',
        heading: /^Search: 魔法$/u,
        open: opens('dialog', '魔法')
    },
    {
        name: 'settings-backup-schedule',
        path: '/settings/backup',
        heading: settings,
        open: opens('listbox', 'Schedule')
    },
    {
        name: 'settings-backup-restore',
        path: '/settings/backup',
        heading: settings,
        open: opens('alertdialog', /^Restore the Snapshot of Nov 14/u)
    },
    {
        name: 'settings-anki-marker',
        path: '/settings/anki',
        heading: settings,
        open: opens('menu', 'Insert marker')
    },
    {
        name: 'setup-manifest',
        path: '/setup',
        heading: /Set up Michigo/u,
        open: opens('dialog', 'Use another Manifest')
    },
    {
        name: 'setup-manifest-warning',
        path: '/setup',
        heading: /Set up Michigo/u,
        open: async page => {
            await opens('dialog', 'Use another Manifest')(page);
            await page.getByRole('textbox').fill('https://manifests.example.org/m.json');
            await page.keyboard.press('Enter');
            await page.getByRole('alertdialog').waitFor();
        }
    },
    {
        name: 'sidebar-search',
        path: '/words',
        heading: /^Word Bank$/u,
        open: async page => {
            await page.getByRole('button', { name: 'Collapse sidebar' }).click();
            await page.getByRole('button', { name: 'Search', exact: true }).click();
            await page.getByRole('dialog').waitFor();
        }
    },
    {
        name: 'reader-word',
        path: '/projects/hoshi/sources/notes-1',
        heading: notes,
        open: async page => {
            await page.locator('[aria-description="Unknown"]').first().click();
            await page.getByRole('dialog').waitFor();
        }
    },
    {
        name: 'reader-pattern',
        path: '/projects/hoshi/sources/notes-1',
        heading: notes,
        open: async page => {
            await page.locator('[aria-description*="Grammar Pattern"]').first().click();
            await page.getByRole('dialog').waitFor();
        }
    },
    {
        name: 'project-sources-move',
        path: '/projects/hoshi/sources',
        heading: hoshi,
        open: opensSubmenu('Menu for 第1話 長い旅のあと', 'Move to')
    },
    {
        name: 'project-sources-group-rename',
        path: '/projects/hoshi/sources',
        heading: hoshi,
        open: opens('dialog', 'Menu for Season 1', 'Rename')
    },
    {
        name: 'source-move-to-group',
        path: '/projects/hoshi/sources/notes-1',
        heading: notes,
        open: opensSubmenu('Source menu', 'Move to group')
    },
    {
        name: 'source-move-to-project',
        path: '/projects/hoshi/sources/notes-1',
        heading: notes,
        open: opensSubmenu('Source menu', 'Move to another Project')
    },
    {
        name: 'settings-reference-reorder',
        path: '/settings/reference',
        heading: settings,
        open: opens('menu', 'Reorder JMdict (English)')
    },
    {
        name: 'settings-general-end',
        path: '/settings/general',
        heading: settings,
        open: scrollsToEnd
    },
    {
        name: 'settings-reference-end',
        path: '/settings/reference',
        heading: settings,
        open: scrollsToEnd
    },
    { name: 'settings-audio-end', path: '/settings/audio', heading: settings, open: scrollsToEnd },
    { name: 'settings-anki-end', path: '/settings/anki', heading: settings, open: scrollsToEnd },
    {
        name: 'settings-backup-end',
        path: '/settings/backup',
        heading: settings,
        open: scrollsToEnd
    },
    { name: 'settings-about-end', path: '/settings/about', heading: settings, open: scrollsToEnd },
    { name: 'not-found', path: '/no-such-page', heading: /Page not found/u }
];
