import { screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../test/render';

describe('Word Lists', () => {
    it('opens on the global Names list and lists every owner', async () => {
        renderRoute('/lists');

        const nav = await screen.findByRole('navigation', { name: 'Word Lists' });

        expect(await screen.findByRole('heading', { name: 'Names', level: 2 })).toBeVisible();
        expect(within(nav).getByText('Global')).toBeInTheDocument();
        expect(within(nav).getByText('星降る森の旅人')).toHaveAttribute('lang', 'ja');
    });

    it('opens a custom list from the nav and removes a word from it', async () => {
        const user = userEvent.setup();
        renderRoute('/lists');

        const nav = await screen.findByRole('navigation', { name: 'Word Lists' });
        await user.click(within(nav).getByRole('link', { name: /Cooking/ }));

        expect(await screen.findByRole('heading', { name: 'Cooking', level: 2 })).toBeVisible();

        await user.click(await screen.findByRole('checkbox', { name: 'Select 雪' }));
        await user.click(screen.getByRole('button', { name: 'Remove from list' }));

        await expect.poll(() => screen.queryByRole('button', { name: '雪' })).toBeNull();
    });

    it('keeps a built-in list from Rename and Delete, and marks Word Lists current', async () => {
        renderRoute('/lists/global-stopwords');

        expect(await screen.findByText('Coverage ignores the words in this list.')).toBeVisible();
        const remove = screen.getByRole('button', { name: 'Delete list' });

        expect(remove).toHaveAttribute('aria-disabled', 'true');
        expect(remove).toHaveAccessibleDescription('Built-in lists cannot be renamed or deleted.');
        expect(screen.getByRole('link', { name: 'Word Lists' })).toHaveAttribute(
            'aria-current',
            'page'
        );
    });

    it('shows a Project list with its Occurrences in the Lists tab', async () => {
        renderRoute('/projects/hoshi/lists');

        expect(await screen.findByRole('heading', { name: 'Names', level: 2 })).toBeVisible();
        expect(screen.getByRole('columnheader', { name: /Occurrences/ })).toBeInTheDocument();
    });

    it('counts what is left after a removal and focuses the next list after Delete', async () => {
        const user = userEvent.setup();
        renderRoute('/lists/cooking');

        await user.click(await screen.findByRole('checkbox', { name: 'Select 雪' }));
        await user.click(screen.getByRole('button', { name: 'Remove from list' }));
        await user.click(screen.getByRole('button', { name: 'Delete list' }));

        const dialog = await screen.findByRole('alertdialog');

        expect(within(dialog).getByText('Its 2 words stay in the Word Bank.')).toBeInTheDocument();

        await user.click(within(dialog).getByRole('button', { name: 'Delete list' }));
        const heading = await screen.findByRole('heading', { name: 'Names', level: 2 });

        await expect.poll(() => document.activeElement).toBe(heading);
    });

    it('does not open a list of another Project', async () => {
        renderRoute('/projects/kaze/lists/magic');

        expect(
            await screen.findByRole('heading', { name: 'Page not found', level: 1 })
        ).toBeVisible();
    });

    it('renames a custom list and adds typed words to it', async () => {
        const user = userEvent.setup();
        renderRoute('/lists/cooking');

        await user.click(await screen.findByRole('button', { name: 'Rename' }));
        const name = await screen.findByRole('textbox', { name: 'Name' });
        expect(name).toHaveValue('Cooking');
        await user.type(name, ' at home');
        await user.click(screen.getByRole('button', { name: 'Save' }));
        expect(await screen.findByText('Renamed the Word List')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Add word' }));
        await user.type(await screen.findByRole('textbox', { name: 'Word or text' }), '冒険の旅');
        await user.click(screen.getByRole('button', { name: 'Add 2 words' }));
        expect(await screen.findByText('Added 2 words')).toBeInTheDocument();
    });
});
