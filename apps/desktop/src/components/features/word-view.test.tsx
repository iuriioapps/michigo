import { screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '@/test/render';

async function openWords() {
    renderRoute('/projects/hoshi/words');

    return screen.findByRole('table', { name: 'Words' });
}

describe('word view', () => {
    it('opens a word in the side panel and returns focus to it on Escape', async () => {
        const user = userEvent.setup();
        const table = await openWords();
        const word = within(table).getByRole('button', { name: '雪' });

        await user.click(word);

        const panel = await screen.findByRole('dialog', { name: 'Word detail' });

        expect(within(panel).getByText('snow')).toBeInTheDocument();

        await user.keyboard('{Escape}');

        await expect.poll(() => document.activeElement).toBe(word);
        expect(screen.queryByRole('dialog', { name: 'Word detail' })).not.toBeInTheDocument();
    });

    it('marks the selected words Known, which moves them out of Unknown', async () => {
        const user = userEvent.setup();
        await openWords();

        await user.click(screen.getByRole('checkbox', { name: 'Select 雪' }));
        await user.click(screen.getByRole('button', { name: 'Mark Known' }));

        await expect.poll(() => screen.queryByRole('button', { name: '雪' })).toBeNull();
    });

    it('filters by JLPT level through a pill', async () => {
        const user = userEvent.setup();
        await openWords();

        await user.click(screen.getByRole('button', { name: 'Filter' }));
        await user.click(await screen.findByRole('menuitem', { name: 'JLPT level' }));
        await user.click(await screen.findByRole('menuitemcheckbox', { name: /N1/ }));
        await user.keyboard('{Escape}');

        const table = screen.getByRole('table', { name: 'Words' });

        await expect.poll(() => within(table).queryByRole('button', { name: '魔法' })).toBeNull();
        expect(within(table).getByRole('button', { name: '夜明け' })).toBeInTheDocument();
    });

    it('opens on Gap words from Show Gap words in the coverage details', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources');

        await user.click(await screen.findByRole('button', { name: /Show the details/ }));
        await user.click(await screen.findByRole('button', { name: 'Show Gap words' }));

        expect(await screen.findByRole('radio', { name: /Gap words/ })).toBeChecked();
    });

    it('returns focus to the word open now, not the one that opened the panel', async () => {
        const user = userEvent.setup();
        const table = await openWords();

        await user.click(within(table).getByRole('button', { name: '雪' }));
        await screen.findByRole('dialog', { name: 'Word detail' });
        const magic = within(table).getByRole('button', { name: '魔法' });
        await user.click(magic);
        // From inside the panel, so the return is the panel's doing and not focus left on the row.
        await user.click(
            within(await screen.findByRole('dialog', { name: 'Word detail' })).getByRole('button', {
                name: 'Play'
            })
        );
        await user.keyboard('{Escape}');

        await expect.poll(() => document.activeElement).toBe(magic);
    });

    it('drops a word from the selection once its Known switch moves it out of the view', async () => {
        const user = userEvent.setup();
        await openWords();

        await user.click(screen.getByRole('checkbox', { name: 'Select 雪' }));

        expect(screen.getByText('1 selected')).toBeInTheDocument();

        await user.click(screen.getByRole('switch', { name: 'Known: 雪' }));

        await expect.poll(() => screen.queryByText('1 selected')).toBeNull();
    });

    it('moves focus to the table after a bulk action removes the selection bar', async () => {
        const user = userEvent.setup();
        await openWords();

        await user.click(screen.getByRole('checkbox', { name: 'Select 雪' }));
        await user.click(screen.getByRole('button', { name: 'Mark Known' }));

        await expect
            .poll(() => document.activeElement?.getAttribute('aria-label'))
            .toMatch(/^Select all/);
    });

    it('applies Show Gap words again after the learner picked another Known value', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/words');

        const showGapWords = async () => {
            await user.click(await screen.findByRole('button', { name: /Show the details/ }));
            await user.click(await screen.findByRole('button', { name: 'Show Gap words' }));
        };

        await showGapWords();
        expect(await screen.findByRole('radio', { name: /Gap words/ })).toBeChecked();

        // The radio itself is visually hidden; its label takes the click.
        const unknown = screen.getByRole('radio', { name: /Unknown/ }).closest('label');

        if (unknown === null) {
            throw new Error('The Unknown option has no label');
        }
        await user.click(unknown);
        await showGapWords();

        await expect.poll(() => screen.getByRole('radio', { name: /Gap words/ })).toBeChecked();
    });

    it('leaves focus where the learner put it outside the panel', async () => {
        const user = userEvent.setup();
        const table = await openWords();

        await user.click(within(table).getByRole('button', { name: '雪' }));
        await screen.findByRole('dialog', { name: 'Word detail' });
        const checkbox = screen.getByRole('checkbox', { name: 'Select 魔法' });
        await user.click(checkbox);
        await user.keyboard('{Escape}');

        await expect.poll(() => screen.queryByRole('dialog', { name: 'Word detail' })).toBeNull();
        expect(document.activeElement).toBe(checkbox);
    });

    it('keeps focus in the view when a bulk action empties it', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/words');

        await user.click(await screen.findByRole('button', { name: 'Select all 35' }));
        await user.click(screen.getByRole('button', { name: 'Mark Known' }));

        await expect
            .poll(() => document.activeElement)
            .toBe(screen.getByRole('radio', { name: /Unknown/ }));
    });

    it('clears the header checkbox when a Known switch moves the only selected word away', async () => {
        const user = userEvent.setup();
        await openWords();

        await user.click(screen.getByRole('checkbox', { name: 'Select 雪' }));
        await user.click(screen.getByRole('switch', { name: 'Known: 雪' }));

        await expect
            .poll(() => screen.getByRole('checkbox', { name: /^Select all/ }))
            .not.toBePartiallyChecked();
    });

    it('asks before deleting the selected words, then clears the selection', async () => {
        const user = userEvent.setup();
        await openWords();

        await user.click(screen.getByRole('checkbox', { name: 'Select 雪' }));
        await user.click(screen.getByRole('checkbox', { name: 'Select 魔法' }));
        await user.click(screen.getByRole('button', { name: 'Delete' }));
        const dialog = await screen.findByRole('alertdialog', { name: 'Delete 2 words?' });
        await user.click(within(dialog).getByRole('button', { name: 'Delete 2 words' }));

        await expect.poll(() => screen.queryByRole('alertdialog')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Mark Known' })).not.toBeInTheDocument();
    });

    it('adds the selected words to a Word List, Names or Stopwords and says so', async () => {
        const user = userEvent.setup();
        await openWords();

        await user.click(screen.getByRole('checkbox', { name: 'Select 雪' }));
        await user.click(screen.getByRole('button', { name: 'Add to Word List' }));
        const lists = await screen.findByRole('menu', { name: 'Word Lists' });
        await user.click(within(lists).getByRole('menuitem', { name: 'Cooking' }));
        expect(await screen.findByText('Added 1 word to Cooking')).toBeInTheDocument();

        await user.click(screen.getByRole('checkbox', { name: 'Select 雪' }));
        await user.click(screen.getByRole('button', { name: 'Add to Names' }));
        expect(await screen.findByText('Added 1 word to Names')).toBeInTheDocument();

        await user.click(screen.getByRole('checkbox', { name: 'Select 雪' }));
        await user.click(screen.getByRole('button', { name: 'Add to Stopwords' }));
        expect(await screen.findByText('Added 1 word to Stopwords')).toBeInTheDocument();
    });

    it('narrows the table to the search text', async () => {
        const user = userEvent.setup();
        const table = await openWords();

        await user.click(screen.getByRole('button', { name: 'Search this table' }));
        await user.type(screen.getByRole('textbox', { name: 'Search this table' }), '雪');

        await expect.poll(() => within(table).queryByRole('button', { name: '魔法' })).toBeNull();
        expect(within(table).getByRole('button', { name: '雪' })).toBeInTheDocument();
    });

    it('reverses the order when the sorted column is clicked', async () => {
        const user = userEvent.setup();
        const table = await openWords();
        const header = within(table).getByRole('columnheader', { name: /Occurrences/ });
        const first = () => within(table).getAllByRole('row')[1]?.textContent;
        const before = first();

        expect(header).toHaveAttribute('aria-sort', 'descending');
        await user.click(within(header).getByRole('button'));

        expect(header).toHaveAttribute('aria-sort', 'ascending');
        await expect.poll(first).not.toBe(before);
    });

    it('brings the words back when a pill is removed', async () => {
        const user = userEvent.setup();
        const table = await openWords();

        await user.click(screen.getByRole('button', { name: 'Filter' }));
        await user.click(await screen.findByRole('menuitem', { name: 'JLPT level' }));
        await user.click(await screen.findByRole('menuitemcheckbox', { name: /N1/ }));
        await user.keyboard('{Escape}');
        await expect.poll(() => within(table).queryByRole('button', { name: '魔法' })).toBeNull();

        await user.click(screen.getByRole('button', { name: 'Remove the JLPT level filter' }));

        expect(await within(table).findByRole('button', { name: '魔法' })).toBeInTheDocument();
    });
});
