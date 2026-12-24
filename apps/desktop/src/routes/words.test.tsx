import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { createApiStub, renderRoute } from '../test/render';

// A file a person picks in the system dialog.
const csv = new File(['expression,kana\n食べる,たべる'], 'known-words.csv');

describe('Word Bank', () => {
    it('lists every word by its number of Sources, and follows a change', async () => {
        const api = createApiStub();
        const list = vi.spyOn(api.words, 'list');
        renderRoute('/words', api);
        expect(await screen.findByText('2 words, 0 Known')).toBeInTheDocument();
        const table = await screen.findByRole('table', { name: 'Words' });

        // No Unrecognized piece, and nothing about the Gap words.
        await expect
            .poll(() =>
                within(table)
                    .getAllByRole('switch')
                    .map(row => row.ariaLabel)
            )
            .toEqual(['Known: 魔法使い', 'Known: 旅']);
        expect(within(table).queryByRole('columnheader', { name: /Occurrences/ })).toBeNull();
        expect(screen.queryByRole('radio', { name: /Gap words/ })).toBeNull();
        expect(screen.getByText('Sorted by Sources, highest first')).toBeInTheDocument();
        expect(list.mock.calls[0]?.[0]).toMatchObject({
            scope: { kind: 'wordBank' },
            known: 'all',
            sort: { by: 'sources', desc: true }
        });

        await userEvent.click(within(table).getByRole('switch', { name: 'Known: 旅' }));
        expect(await screen.findByText('2 words, 1 Known')).toBeInTheDocument();
        await userEvent.click(within(table).getByRole('button', { name: '旅' }));
        await screen.findByRole('dialog', { name: 'Word detail' });
    });

    it('keeps its view, and exports the words of it', async () => {
        const api = createApiStub();
        const save = vi.spyOn(api.words, 'export');
        const { router } = renderRoute('/words', api);
        await userEvent.click(await screen.findByText(/^Unknown/));
        await userEvent.click(screen.getByRole('button', { name: /^Word$/ }));
        await screen.findByRole('button', { name: 'Sort by Sources again' });
        await router.navigate({ to: '/' });
        await router.navigate({ to: '/words' });

        expect(await screen.findByRole('radio', { name: /Unknown/ })).toBeChecked();
        await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
        await waitFor(() => {
            expect(save.mock.lastCall?.[0]).toMatchObject({
                scope: { kind: 'wordBank' },
                known: 'unknown',
                sort: { by: 'word' },
                name: 'Word Bank'
            });
        });
        expect(await screen.findByText('Exported 2 words as CSV')).toBeInTheDocument();
    });

    it('offers to add a word while it is empty', async () => {
        const api = createApiStub();
        const run = crypto.randomUUID();
        for await (const _ of await api.words.change({ run, kind: 'delete', ids: [1, 2] }, {})) {
            // Until both words are gone.
        }
        renderRoute('/words', api);

        await screen.findByText(/add a Source to a Project/);
        await userEvent.click(screen.getAllByRole('button', { name: 'Add word' }).at(-1)!);
        expect(await screen.findByRole('dialog', { name: 'Add word' })).toBeInTheDocument();
    });

    it('walks a CSV import from the file to the result', async () => {
        const user = userEvent.setup();
        renderRoute('/words');

        await user.click(await screen.findByRole('button', { name: 'Import CSV' }));
        await user.upload(await screen.findByLabelText('Choose a file'), csv);

        const dialog = await screen.findByRole('dialog', {
            name: 'Import words from known-words.csv'
        });

        await user.click(within(dialog).getByRole('button', { name: 'Preview' }));
        await user.click(await screen.findByRole('checkbox', { name: 'ググる' }));
        await user.click(screen.getByRole('button', { name: 'Import 381 words' }));

        expect(await screen.findByRole('dialog', { name: 'Import finished' })).toBeInTheDocument();
    });

    it('starts a CSV import over when it opens again', async () => {
        const user = userEvent.setup();
        renderRoute('/words');

        await user.click(await screen.findByRole('button', { name: 'Import CSV' }));
        await user.upload(await screen.findByLabelText('Choose a file'), csv);
        await user.click(await screen.findByRole('button', { name: 'Cancel' }));
        await expect.poll(() => screen.queryByRole('dialog')).toBeNull();

        await user.click(screen.getByRole('button', { name: 'Import CSV' }));

        // It fades in, so the check waits for the end of the fade.
        await expect
            .poll(() => screen.queryByRole('button', { name: 'Choose a file' }))
            .toBeVisible();
    });

    it('marks the ticked words Known from Update from Anki', async () => {
        const user = userEvent.setup();
        renderRoute('/words');

        await user.click(await screen.findByRole('button', { name: 'Update from Anki' }));
        await user.click(await screen.findByRole('button', { name: 'Continue' }));
        await user.click(await screen.findByRole('checkbox', { name: 'Include 魔法' }));
        await user.click(screen.getByRole('button', { name: 'Mark 4 words Known' }));

        expect(await screen.findByText('4 words marked Known')).toBeInTheDocument();
    });

    it('keeps focus on a CSV option while it is ticked', async () => {
        const user = userEvent.setup();
        renderRoute('/words');

        await user.click(await screen.findByRole('button', { name: 'Import CSV' }));
        await user.upload(await screen.findByLabelText('Choose a file'), csv);

        const overwrite = await screen.findByRole('checkbox', {
            name: 'Overwrite my existing translations and notes'
        });
        await user.click(overwrite);

        expect(overwrite).toHaveFocus();
    });
});
