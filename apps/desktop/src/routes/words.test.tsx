import { ORPCError } from '@orpc/client';
import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { type ApiStub, createApiStub, renderRoute } from '../test/render';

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

    it('adds the ticked parts of a text, without the particle', async () => {
        const api = createApiStub();
        const add = vi.spyOn(api.words, 'add');
        add.mockRejectedValueOnce(new ORPCError('storage.failed'));
        renderRoute('/words', api);
        await userEvent.click(await screen.findByRole('button', { name: 'Add word' }));
        const dialog = await screen.findByRole('dialog', { name: 'Add word' });
        const field = within(dialog).getByRole('textbox', { name: 'Word or text' });

        await userEvent.fill(field, '冒険がぬるぽ');
        await within(dialog).findAllByText('Michigo found 3 parts. Tick the ones to add.');
        await userEvent.click(within(dialog).getByRole('checkbox', { name: /が/ }));
        await userEvent.click(
            within(dialog).getByRole('checkbox', { name: /ぬるぽ.*Unrecognized/ })
        );
        await userEvent.click(within(dialog).getByRole('checkbox', { name: /が/ }));
        const submit = within(dialog).getByRole('button', { name: 'Add 2 words' });
        await userEvent.click(submit);
        expect(await within(dialog).findByText(/storage\.failed/)).toBeInTheDocument();
        await userEvent.click(submit);

        expect(await screen.findByText('Added 2 words')).toBeInTheDocument();
        expect(add.mock.lastCall?.[0]).toEqual({ text: '冒険がぬるぽ', parts: [0, 2] });
        expect(await screen.findByText('4 words, 0 Known')).toBeInTheDocument();
        await expect.poll(() => screen.queryByRole('dialog', { name: 'Add word' })).toBeNull();
    });

    it('adds only what it found in the text that is there now', async () => {
        const api = createApiStub();
        const { promise: held, resolve: release } = Promise.withResolvers<undefined>();
        const add = vi.spyOn(api.words, 'add');
        renderRoute('/words', {
            ...api,
            words: {
                ...api.words,
                split: async (input, options) => {
                    if (input.text === '旅') {
                        await held;
                    }

                    return api.words.split(input, options);
                }
            }
        });
        await userEvent.click(await screen.findByRole('button', { name: 'Add word' }));
        const field = await screen.findByRole('textbox', { name: 'Word or text' });

        await userEvent.fill(field, 'magic');
        expect((await screen.findAllByText('Michigo found no Japanese text.'))[0]).toBeVisible();
        await userEvent.fill(field, '冒険');
        await screen.findByText('ぼうけん');
        await userEvent.fill(field, '旅');
        await screen.findByRole('button', { name: 'Add word', busy: true });
        await userEvent.keyboard('{Enter}');
        expect(add).not.toHaveBeenCalled();
        release(undefined);
        await screen.findByText('たび');
        await userEvent.keyboard('{Enter}');

        expect(await screen.findByText('Already in the Word Bank')).toBeInTheDocument();
        expect(add.mock.lastCall?.[0]).toEqual({ text: '旅', parts: [0] });
    });

    it('adds once, and stays open until that is done', async () => {
        const api = createApiStub();
        const { promise: held, resolve: release } = Promise.withResolvers<undefined>();
        const add = vi.fn<ApiStub['words']['add']>(async (input, options) => {
            await held;

            return api.words.add(input, options);
        });
        const split = vi.spyOn(api.words, 'split');
        renderRoute('/words', { ...api, words: { ...api.words, add } });
        await userEvent.click(await screen.findByRole('button', { name: 'Add word' }));
        const dialog = await screen.findByRole('dialog', { name: 'Add word' });
        const field = within(dialog).getByRole('textbox', { name: 'Word or text' });

        // A tick belongs to its text.
        await userEvent.fill(field, '冒険が旅');
        await userEvent.click(await within(dialog).findByRole('checkbox', { name: /冒険/ }));
        await userEvent.fill(field, '旅が冒険');
        await within(dialog).findByRole('button', { name: 'Add 2 words' });
        const asked = split.mock.calls.length;
        field.focus();
        await userEvent.keyboard('{Enter}{Enter}');
        await within(dialog).findByRole('button', { busy: true });
        await userEvent.keyboard('{Escape}');
        expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
        release(undefined);

        expect(await screen.findByText('Added 1 word')).toBeInTheDocument();
        expect(add).toHaveBeenCalledOnce();
        expect(split).toHaveBeenCalledTimes(asked);
        await expect.poll(() => screen.queryByRole('dialog', { name: 'Add word' })).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'Add word' }));
        expect(await screen.findByRole('textbox', { name: 'Word or text' })).toHaveValue('');
    });

    it('asks before it promotes a text that it does not recognize', async () => {
        renderRoute('/words');
        await userEvent.click(await screen.findByRole('button', { name: 'Add word' }));
        await userEvent.fill(
            await screen.findByRole('textbox', { name: 'Word or text' }),
            'ぬるぽ'
        );

        await userEvent.click(await screen.findByRole('button', { name: 'Promote and add' }));
        expect(await screen.findByText('Added 1 word')).toBeInTheDocument();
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
