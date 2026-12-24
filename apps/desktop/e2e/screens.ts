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
            // A packaged app lists what its own copy of the Manifest has.
            await page.getByText('Reading the Manifest').waitFor({ state: 'hidden' });
        }
    },
    { name: 'not-found', path: '/no-such-page', heading: /Page not found/u }
];
