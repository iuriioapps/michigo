import type { WordRow } from '@michigo/core/schemas';
import { ORPCError } from '@orpc/client';
import { cleanup, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { page as browser, userEvent } from 'vitest/browser';

import { orpc } from '@/lib/rpc';
import { type ApiStub, createApiStub, renderRoute } from '@/test/render';

type List = ApiStub['words']['list'];

/** A Project with the group 春, which holds the Source 旅の本, and with one Source of its own. */
async function setup(change: (api: ApiStub) => Partial<ApiStub['words']> = () => ({})) {
    const stub = createApiStub();
    const list = vi.fn<List>(stub.words.list);
    const api = { ...stub, words: { ...stub.words, list, ...change(stub) } };
    const { id: projectId } = await api.projects.create({ name: 'Lantern Street' }, {});
    const group = await api.groups.create({ projectId, name: '春' }, {});
    const source = await api.sources.create({ projectId, title: '旅の本', text: '旅' }, {});
    await api.sources.move({ id: source.id, groupId: group.id, index: 0 }, {});
    await api.sources.create({ projectId, title: '海の本', text: '海' }, {});

    return { api, list, projectId, group, source };
}

const rows = () =>
    screen
        .queryAllByRole('row')
        .slice(1)
        .map(row => within(row).queryAllByRole('cell')[1]?.textContent)
        .filter(text => text !== undefined);
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const box = (name: string) => screen.findByRole('checkbox', { name });
const lastQuery = (list: ReturnType<typeof vi.fn<List>>) => list.mock.lastCall?.[0];

const word = (id: number): WordRow => ({
    wordId: id,
    text: `語${String(id - 1)}`,
    occurrences: 1,
    sources: 1,
    known: false
});

/** 250 words, more than one window. */
const many: List = ({ offset, limit }) =>
    Promise.resolve({
        rows: Array.from({ length: 250 }, (_, index) => word(index + 1)).slice(
            offset,
            offset + limit
        ),
        total: 250,
        unrecognized: 0
    });

/** Reads each word of `many`, which the stub does not have. */
const anyWord =
    (api: ApiStub): ApiStub['words']['get'] =>
    async ({ id }, options) => ({ ...(await api.words.get({ id: 1 }, options)), id });

/** The place of the Gap words line, with the header at 0. */
const lineAt = () =>
    screen
        .getAllByRole('row', { hidden: true })
        .findIndex(row => row.textContent.startsWith('Gap words end here'));
const piece = (count: number) =>
    screen.findByRole('menuitemcheckbox', {
        name: new RegExp(`^Unrecognized\\s*${String(count)}`)
    });

/** What gives way to the panel in a wide window. */
const sources = () => screen.queryByRole('columnheader', { name: /Sources/ });
const exporting = () => screen.queryByRole('button', { name: 'Export CSV' });

/** The row of the word in the panel. */
const current = () =>
    screen.getAllByRole('row').find(row => row.hasAttribute('aria-current'))?.textContent;

describe('the words of a stored Project', () => {
    it('open with the unknown ones and their counts', async () => {
        const { api, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);

        expect(await screen.findByText('魔法使い')).toHaveAttribute('lang', 'ja');
        await expect.poll(rows).toEqual(expect.arrayContaining(['魔法使い', '旅', 'の']));
        for (const name of [/^Unknown\s*3/, /^Gap words\s*3/, /^Known\s*0/, /^All\s*3/]) {
            expect(await screen.findByRole('radio', { name })).toBeInTheDocument();
        }
        expect(screen.getAllByText('3 unknown words (1 Unrecognized)')[0]).toBeVisible();
        expect(screen.getByText('Sorted by Occurrences, highest first')).toBeVisible();
        // Nothing gives them yet.
        expect(screen.queryByRole('columnheader', { name: /JLPT/ })).toBeNull();
    });

    it('take the word away that is marked Known, and keep the focus in the table', async () => {
        const { api, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);

        (await screen.findByRole('switch', { name: 'Known: 魔法使い' })).focus();
        await userEvent.keyboard(' ');

        await expect.poll(() => screen.queryByText('魔法使い')).toBeNull();
        expect(await screen.findByRole('radio', { name: /^Known\s*1/ })).toBeInTheDocument();
        await expect
            .poll(() => document.activeElement?.getAttribute('aria-label'))
            .toBe('Known: 旅');
    });

    it('turn the switch back when it cannot be saved', async () => {
        const { api, projectId } = await setup(() => ({
            setKnown: () => Promise.reject(new ORPCError('storage.busy'))
        }));
        renderRoute(`/projects/${projectId}/words`, api);

        await userEvent.click(await screen.findByRole('switch', { name: 'Known: 旅' }));

        expect(await screen.findByText(/storage\.busy/)).toBeInTheDocument();
        await expect
            .poll(() => screen.getByRole('switch', { name: 'Known: 旅' }).ariaChecked)
            .toBe('false');
    });

    it('narrow to a group, and keep that with the sort until the learner changes it', async () => {
        const { api, list, projectId, group } = await setup();
        const { router } = renderRoute(`/projects/${projectId}/words`, api);

        await userEvent.click(await screen.findByRole('button', { name: /^Scope/ }));
        await userEvent.click(await screen.findByRole('menuitemradio', { name: /^春/ }));
        await userEvent.click(await screen.findByRole('button', { name: /^Word\b/ }));
        await expect
            .poll(() => lastQuery(list))
            .toMatchObject({
                scope: { kind: 'group', id: group.id },
                sort: { by: 'word', desc: false }
            });

        await router.navigate({ to: '/' });
        await router.navigate({ to: '/projects/$projectId/words', params: { projectId } });
        expect(await screen.findByRole('button', { name: /^Scope\s*春/ })).toBeVisible();
        await userEvent.click(screen.getByRole('button', { name: /^Occurrences/ }));
        // Read before, so main is not asked again.
        expect(await screen.findByText('Sorted by Occurrences, highest first')).toBeVisible();

        // The group goes while the view still names it.
        await api.groups.delete({ id: group.id }, {});
        cleanup();
        renderRoute(`/projects/${projectId}/words`, api);
        expect(await screen.findByRole('button', { name: /Whole Project/ })).toBeVisible();
    });

    it('show the Gap words from the Coverage of the Project', async () => {
        const { api, list, projectId } = await setup();
        renderRoute(`/projects/${projectId}/sources`, api);

        await userEvent.click(await screen.findByRole('button', { name: /% Coverage/ }));
        await userEvent.click(await screen.findByRole('button', { name: /Gap words/ }));

        await expect.poll(() => lastQuery(list)?.known).toBe('gap');
        expect(await screen.findByRole('radio', { name: /^Gap words/ })).toBeChecked();
    });

    it('read the window that the learner scrolls to', async () => {
        const list = vi.fn<List>(many);
        const { api, projectId } = await setup(() => ({ list }));
        renderRoute(`/projects/${projectId}/words`, api);
        const table = (await screen.findByText('語0')).closest('table');
        const offsets = () => new Set(list.mock.calls.map(([{ offset }]) => offset));
        expect(offsets()).toEqual(new Set([0]));

        table?.parentElement?.scrollTo({ top: 1_000_000 });

        await expect.poll(() => screen.queryByText('語249')).not.toBeNull();
        expect(offsets()).toContain(150);
    });

    it('keep the focus when a word far down leaves', async () => {
        const gone = new Set<number>();
        const { api, projectId } = await setup(() => ({
            list: ({ offset, limit }) => {
                const left = Array.from({ length: 250 }, (_, index) => index + 1)
                    .filter(id => !gone.has(id))
                    .map(word);

                return Promise.resolve({
                    rows: left.slice(offset, offset + limit),
                    total: left.length,
                    unrecognized: 0
                });
            },
            setKnown: ({ ids }) => {
                ids.forEach(id => gone.add(id));

                return Promise.resolve();
            }
        }));
        renderRoute(`/projects/${projectId}/words`, api);
        const table = (await screen.findByText('語0')).closest('table');
        table?.parentElement?.scrollTo({ top: 1_000_000 });

        (await screen.findByRole('switch', { name: 'Known: 語240' })).focus();
        await userEvent.keyboard(' ');

        await expect
            .poll(() => document.activeElement?.getAttribute('aria-label'))
            .toBe('Known: 語241');
    });

    it('say nothing about the new view while they show the rows of the old one', async () => {
        const rest = Promise.withResolvers<undefined>();
        const { api, projectId } = await setup(stub => ({
            list: async (input, options) => {
                if (input.known === 'known') {
                    await rest.promise;
                }

                return stub.words.list(input, options);
            }
        }));
        renderRoute(`/projects/${projectId}/words`, api);
        await screen.findByText('旅');

        screen.getByRole('radio', { name: /^Known/ }).click();

        expect(screen.getByText('旅')).toBeInTheDocument();
        expect(screen.queryByText(/unknown words|Known words/)).toBeNull();
        rest.resolve(undefined);
        expect(await screen.findByText('No Known words')).toBeInTheDocument();
        expect(screen.getAllByText('0 Known words')[0]).toBeVisible();
    });

    it('mark all words of the view Known, after a question that counts them', async () => {
        const { api, projectId } = await setup();
        const change = vi.spyOn(api.words, 'change');
        renderRoute(`/projects/${projectId}/words`, api);

        await userEvent.click(await button('Select all 3'));
        expect(screen.getByText('All 3 selected')).toBeVisible();
        await userEvent.click(await button('Mark Known'));

        const dialog = await screen.findByRole('alertdialog', { name: 'Mark 2 words Known?' });
        expect(dialog).toHaveTextContent('1 selected row stays as it is');
        expect(change).not.toHaveBeenCalled();
        await userEvent.click(within(dialog).getByRole('button', { name: 'Mark 2 words Known' }));

        expect(await screen.findByText('Marked 2 words Known')).toBeInTheDocument();
        expect(change.mock.calls[0]?.[0]).toMatchObject({ kind: 'known', ids: [1, 2] });
        expect(await screen.findByRole('radio', { name: /^Known\s*2/ })).toBeInTheDocument();
        await expect.poll(rows).toEqual(['の']);
        expect(screen.queryByRole('button', { name: 'Mark Known' })).toBeNull();
        await expect
            .poll(() => document.activeElement?.closest('thead, [role="radiogroup"]'))
            .not.toBeNull();
    });

    it('delete the selected words, and read the text of their Sources again', async () => {
        const { api, projectId } = await setup();
        const change = vi.spyOn(api.words, 'change');
        const { queryClient } = renderRoute(`/projects/${projectId}/words`, api);
        const text = orpc.sources.read.queryKey({ input: { id: crypto.randomUUID() } });
        await queryClient.prefetchQuery({ queryKey: text, queryFn: () => 'read before' });

        await userEvent.click(await box('Select 旅'));
        await userEvent.click(await button('Delete'));
        const dialog = await screen.findByRole('alertdialog', { name: 'Delete 1 word?' });
        expect(dialog).toHaveTextContent('You lose its Known value');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Delete 1 word' }));

        expect(await screen.findByText('Deleted 1 word')).toBeInTheDocument();
        expect(change.mock.calls[0]?.[0]).toMatchObject({ kind: 'delete', ids: [2] });
        await expect.poll(rows).toEqual(['魔法使い', 'の']);
        expect(queryClient.getQueryData(text)).toBeUndefined();
    });

    it('ask nothing when no selected word would change', async () => {
        const { api, projectId } = await setup();
        const change = vi.spyOn(api.words, 'change');
        renderRoute(`/projects/${projectId}/words`, api);

        await userEvent.click(await box('Select の'));
        await userEvent.click(await button('Delete'));
        expect(await screen.findByText(/^Nothing to delete/)).toBeInTheDocument();
        await userEvent.click(await box('Select 旅'));
        await userEvent.click(await button('Mark unknown'));
        expect(await screen.findByText(/^Nothing to mark/)).toBeInTheDocument();

        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(change).not.toHaveBeenCalled();
    });

    it('forget the selection with the view, and keep it with a sort', async () => {
        const { api, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await box('Select 旅'));

        await userEvent.click(await button(/^Occurrences/));
        await expect.poll(() => screen.queryByText('1 selected')).not.toBeNull();
        (await screen.findByRole('radio', { name: /^All/ })).click();
        await expect.poll(() => screen.queryByText('1 selected')).toBeNull();
        (await screen.findByRole('radio', { name: /^Unknown/ })).click();
        await expect.poll(async () => (await box('Select 旅')).ariaChecked).toBe('false');

        // A word that leaves the view leaves the selection.
        await userEvent.click(await box('Select 旅'));
        await userEvent.click(await screen.findByRole('switch', { name: 'Known: 旅' }));
        await expect.poll(() => screen.queryByText('1 selected')).toBeNull();
        await userEvent.click(await box('Select 魔法使い'));
        await userEvent.click(await button('Clear selection'));
        expect(screen.queryByText('1 selected')).toBeNull();
        expect(document.activeElement?.closest('thead')).not.toBeNull();
    });

    it('show how far a long action is, and stop it', async () => {
        const next = Promise.withResolvers<undefined>();
        const { api, projectId } = await setup(() => ({
            change: () =>
                Promise.resolve(
                    (async function* () {
                        yield { done: 1, total: 2 };
                        await next.promise;
                        yield { done: 1, total: 2 };
                    })()
                ),
            stopChange: () => {
                next.resolve(undefined);

                return Promise.resolve();
            }
        }));
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('Select all 3'));
        await userEvent.click(await button('Mark Known'));
        await userEvent.click(await button('Mark 2 words Known'));

        expect(await screen.findByText('Marking 2 words Known')).toBeInTheDocument();
        expect(screen.getByRole('progressbar', { name: 'Marking 2 words Known' })).toHaveAttribute(
            'aria-valuenow',
            '50'
        );
        // One action at a time.
        await userEvent.click(await box('Select 旅'));
        expect(await button('Delete')).toHaveAttribute('aria-disabled', 'true');
        await userEvent.click(await button('Cancel'));

        expect(await screen.findByText('Marked 1 word Known')).toBeInTheDocument();
        expect(screen.queryByRole('progressbar')).toBeNull();
        // What was selected meanwhile may have left the view.
        await expect.poll(() => screen.queryByText('1 selected')).toBeNull();
    });

    it('say nothing when an action was stopped before its first word', async () => {
        const next = Promise.withResolvers<undefined>();
        const { api, projectId } = await setup(() => ({
            change: () =>
                Promise.resolve(
                    (async function* () {
                        await next.promise;
                        yield { done: 0, total: 1 };
                    })()
                )
        }));
        const stop = vi.spyOn(api.words, 'stopChange');
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await box('Select 旅'));
        await userEvent.click(await button('Mark Known'));
        await userEvent.click(await button('Mark 1 word Known'));

        (await button('Cancel')).focus();
        await userEvent.keyboard('{Enter}');
        expect(document.activeElement).not.toBe(document.body);
        next.resolve(undefined);

        await expect.poll(() => screen.queryByText('Marking 1 word Known')).toBeNull();
        expect(screen.queryByText(/^Marked/)).toBeNull();
        // Once more, in case main did not know the action the first time.
        expect(stop).toHaveBeenCalledTimes(2);
    });

    it('name the failure of an action, and what it changed before', async () => {
        const { api, projectId } = await setup(() => ({
            change: () =>
                Promise.resolve(
                    (async function* () {
                        yield await Promise.resolve({ done: 1, total: 2 });
                        throw new ORPCError('storage.busy');
                    })()
                )
        }));
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('Select all 3'));
        await userEvent.click(await button('Mark Known'));
        await userEvent.click(await button('Mark 2 words Known'));

        expect(await screen.findByText(/storage\.busy/)).toBeInTheDocument();
        expect(screen.getByText('Marked 1 word Known')).toBeInTheDocument();
    });

    it('ask nothing for a view that the learner has left', async () => {
        const answer = Promise.withResolvers<undefined>();
        const { api, projectId } = await setup(stub => ({
            preview: async (input, options) => {
                await answer.promise;

                return stub.words.preview(input, options);
            }
        }));
        const preview = vi.spyOn(api.words, 'preview');
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('Select all 3'));
        await userEvent.click(await button('Delete'));
        (await screen.findByRole('radio', { name: /^All/ })).click();
        await screen.findByText('3 words (1 Unrecognized)', { selector: 'span' });
        answer.resolve(undefined);

        await expect.poll(() => preview.mock.settledResults.length).toBe(1);
        await userEvent.click(await box('Select 旅'));
        expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('leave out a word whose Known value could not be saved', async () => {
        const { api, projectId } = await setup(() => ({
            setKnown: () => Promise.reject(new ORPCError('storage.busy'))
        }));
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('Select all 3'));
        await userEvent.click(await box('Select 旅'));

        await userEvent.click(await screen.findByRole('switch', { name: 'Known: 旅' }));

        expect(await screen.findByText(/storage\.busy/)).toBeInTheDocument();
        await expect.poll(async () => (await box('Select 旅')).ariaChecked).toBe('false');
    });

    it('keep the focus when an action empties the table', async () => {
        const { api, projectId } = await setup(stub => ({
            list: async (input, options) => {
                const page = await stub.words.list(input, options);
                const listed = page.rows.filter(({ wordId }) => wordId !== undefined);

                return { rows: listed, total: listed.length, unrecognized: 0 };
            }
        }));
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('Select all 2'));
        await userEvent.click(await button('Mark Known'));
        await userEvent.click(await button('Mark 2 words Known'));

        expect(await screen.findByText('Every word in this Scope is Known.')).toBeInTheDocument();
        await expect
            .poll(() => document.activeElement)
            .toBe(screen.getByRole('radio', { name: /^Unknown/ }));
    });

    it('search as the learner types, and clear that when nothing is found', async () => {
        const { api, list, projectId } = await setup();
        const { router } = renderRoute(`/projects/${projectId}/words`, api);

        await userEvent.click(await button('Search this table'));
        await userEvent.fill(await screen.findByRole('textbox'), '旅');
        await expect.poll(rows).toEqual(['旅']);
        expect(lastQuery(list)?.search).toBe('旅');
        expect(screen.getAllByText('1 of 3 unknown words matches')[0]).toBeVisible();

        // The view keeps it until the app quits.
        await router.navigate({ to: '/' });
        await router.navigate({ to: '/projects/$projectId/words', params: { projectId } });
        expect(await screen.findByRole('textbox')).toHaveValue('旅');

        await userEvent.fill(screen.getByRole('textbox'), 'xyz');
        await expect.poll(() => screen.queryByText('旅')).toBeNull();
        await userEvent.click(await button('Clear filters'));
        await expect.poll(rows).toHaveLength(3);
        expect(screen.queryByRole('textbox')).toBeNull();
    });

    it('filter by several properties, with a count for each value', async () => {
        const { api, list, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);

        await userEvent.click(await button('Filter'));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Kind' }));
        // Its values open at once.
        await userEvent.click(
            await screen.findByRole('menuitemcheckbox', { name: /^Unrecognized\s*1/ })
        );
        await expect.poll(rows).toEqual(['の']);
        await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: /^Word\s*2/ }));
        await expect.poll(rows).toHaveLength(3);
        await userEvent.keyboard('{Escape}');

        await userEvent.click(await button('Add filter'));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Part of speech' }));
        await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: /^Noun\s*2/ }));
        await expect
            .poll(() => lastQuery(list))
            .toMatchObject({ partOfSpeech: ['noun'], kind: ['word', 'unrecognized'] });
        await userEvent.keyboard('{Escape}');

        await userEvent.click(await button('Remove the Kind filter'));
        await expect.poll(() => lastQuery(list)?.kind).toBeUndefined();
        await userEvent.click(await button('Clear filters'));
        await expect.poll(rows).toHaveLength(3);
        expect(screen.queryByRole('group', { name: 'Active filters' })).toBeNull();
    });

    it('drop a filter that closes without a value', async () => {
        const { api, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);

        await userEvent.click(await button('Filter'));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Kind' }));
        await screen.findByRole('menuitemcheckbox', { name: /^Word/ });
        await userEvent.keyboard('{Escape}');

        await expect
            .poll(() => screen.queryByRole('button', { name: 'Remove the Kind filter' }))
            .toBeNull();
    });

    it('mark only the words that match', async () => {
        const { api, projectId } = await setup();
        const change = vi.spyOn(api.words, 'change');
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await box('Select 旅'));
        await userEvent.click(await button('Search this table'));
        await userEvent.fill(await screen.findByRole('textbox'), '魔法');
        // Another search clears the selection.
        await expect.poll(() => screen.queryByText('1 selected')).toBeNull();

        await userEvent.click(await button('Select 1'));
        await userEvent.click(await button('Mark Known'));
        await userEvent.click(await button('Mark 1 word Known'));

        await expect.poll(() => change.mock.calls[0]?.[0].ids).toEqual([1]);
    });

    it('put the Gap words line after the last one that the filters leave', async () => {
        // The view leaves 魔法使い, 旅 and の. The search says how many of them are Gap words.
        const { api, projectId } = await setup(stub => ({
            list: async (input, options) => {
                const all = await stub.words.list({ ...input, search: undefined }, options);

                return input.known === 'gap' ? { ...all, total: Number(input.search) } : all;
            }
        }));
        renderRoute(`/projects/${projectId}/words`, api);

        await userEvent.click(await button('Search this table'));
        await userEvent.fill(await screen.findByRole('textbox'), '1');
        await expect.poll(lineAt).toBe(2);
        await userEvent.fill(screen.getByRole('textbox'), '2');
        await expect.poll(lineAt).toBe(3);
        await userEvent.fill(screen.getByRole('textbox'), '0');
        await expect.poll(lineAt).toBe(-1);
    });

    it('keep the focus when a filter goes', async () => {
        const { api, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);
        const filter = async () => {
            await userEvent.click(await button(/^Filter/));
            await userEvent.click(await screen.findByRole('menuitem', { name: 'Kind' }));
            await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: /^Word/ }));
            await userEvent.keyboard('{Escape}');
        };
        const isFilterFocused = () => expect(button('Filter')).resolves.toHaveFocus();

        await filter();
        expect(await button('Filter 1 active')).toBeVisible();
        await userEvent.click(await button('Remove the Kind filter'));
        await vi.waitFor(isFilterFocused);

        await filter();
        await userEvent.click(await button('Clear filters'));
        await vi.waitFor(isFilterFocused);

        await filter();
        await userEvent.click(await button(/^Kind/));
        await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: /^Word/ }));
        await userEvent.keyboard('{Escape}');
        await vi.waitFor(isFilterFocused);
        expect(screen.queryByRole('button', { name: 'Remove the Kind filter' })).toBeNull();

        await userEvent.click(await button('Search this table'));
        await userEvent.fill(await screen.findByRole('textbox'), 'xyz');
        await userEvent.click(await button('Clear filters'));
        await vi.waitFor(isFilterFocused);
    });

    it('forget a filter without a value when the learner leaves', async () => {
        const { api, projectId } = await setup();
        const { router } = renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('Filter'));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Kind' }));
        await screen.findByRole('menuitemcheckbox', { name: /^Word/ });

        await router.navigate({ to: '/' });
        await router.navigate({ to: '/projects/$projectId/words', params: { projectId } });

        expect(await button('Filter')).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Remove the Kind filter' })).toBeNull();
    });

    it('keep a chosen value that no word has any more', async () => {
        const { api, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('Filter'));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Kind' }));
        await userEvent.click(await piece(1));
        await userEvent.keyboard('{Escape}');

        screen.getByRole('radio', { name: /^Known/ }).click();
        await userEvent.click(await button(/^Kind/));
        await userEvent.click(await piece(0));
        await expect.poll(async () => (await piece(0)).ariaChecked).toBe('false');
    });

    it('say in the menu that the values did not load', async () => {
        const { api, projectId } = await setup(() => ({
            filterValues: () => Promise.reject(new ORPCError('storage.failed'))
        }));
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('Filter'));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Kind' }));

        expect(
            await screen.findByRole('menuitem', { name: /^The values did not load/ })
        ).toBeVisible();
    });

    it('leave Escape to the IME while it converts', async () => {
        const { api, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('Search this table'));
        const field = await screen.findByRole('textbox');
        await userEvent.fill(field, '旅');

        field.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true })
        );
        expect(field).toHaveValue('旅');
        expect(field).toHaveAttribute('maxlength', '200');
        await userEvent.keyboard('{Escape}');
        await vi.waitFor(async () => expect(await button('Search this table')).toHaveFocus());
        await expect.poll(rows).toHaveLength(3);
    });

    it('open a word beside the table, and move through the rows from there', async () => {
        const { api, projectId } = await setup(stub => ({ list: many, get: anyWord(stub) }));
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('語1'));
        const panel = await screen.findByRole('dialog', { name: 'Word detail' });
        const known = async () => within(panel).findByRole('switch', { name: 'Known' });

        await expect.poll(async () => document.activeElement === (await known())).toBe(true);
        expect(current()).toContain('語1');

        await userEvent.keyboard('{ArrowDown}{ArrowDown}');
        expect(within(panel).getByRole('heading', { name: '語3' })).toBeVisible();
        expect(current()).toContain('語3');
        expect(await known()).toHaveFocus();

        // The table scrolls along, past the last row on the screen.
        screen.getByRole('table').parentElement?.scrollTo({ top: 45 * 100 });
        await userEvent.click(await button('語105'));
        await userEvent.keyboard('{ArrowDown}'.repeat(20));
        await expect.poll(current).toContain('語125');
        expect(panel.contains(document.activeElement)).toBe(true);

        await userEvent.keyboard('{Escape}');
        await expect
            .poll(() => document.activeElement?.closest('tr')?.hasAttribute('aria-current') ?? null)
            .toBe(false);
        expect(document.activeElement?.textContent).toBe('語125');
    });

    it('stop at the first and at the last row', async () => {
        const { api, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);
        const order = await expect.poll(rows).toHaveLength(3).then(rows);
        await userEvent.click(await button(order[0]!));
        const panel = await screen.findByRole('dialog', { name: 'Word detail' });

        await userEvent.keyboard('{ArrowUp}');
        expect(within(panel).getByRole('heading', { name: order[0]! })).toBeVisible();
        await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
        expect(within(panel).getByRole('heading', { name: order[2]! })).toBeVisible();
        expect(panel.contains(document.activeElement)).toBe(true);
    });

    it('keep a word open that leaves the view, and go on from its place', async () => {
        const { api, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);
        await expect.poll(rows).toHaveLength(3);
        await userEvent.click(await button('魔法使い'));
        const panel = await screen.findByRole('dialog', { name: 'Word detail' });
        const at = rows().indexOf('魔法使い');

        await userEvent.click(await within(panel).findByRole('switch', { name: 'Known' }));
        await expect.poll(rows).toHaveLength(2);
        expect(within(panel).getByRole('switch', { name: 'Known' })).toBeChecked();

        const next = rows()[at]!;
        await userEvent.keyboard('{ArrowDown}');
        expect(within(panel).getByRole('heading', { name: next })).toBeVisible();
    });

    it('go on from where the open row stands now', async () => {
        const { api, projectId } = await setup();
        let left = Array.from({ length: 9 }, (_, index) => word(index + 1));
        const list: List = async () => ({ rows: left, total: left.length, unrecognized: 0 });
        const setKnown: ApiStub['words']['setKnown'] = async ({ ids }) => {
            left = left.filter(({ wordId }) => !ids.includes(wordId ?? 0));
        };
        renderRoute(`/projects/${projectId}/words`, {
            ...api,
            words: { ...api.words, list, setKnown, get: anyWord(api) }
        });
        await userEvent.click(await button('語0'));
        const panel = await screen.findByRole('dialog', { name: 'Word detail' });
        const opened = () => within(panel).getByRole('heading', { level: 2 }).textContent;

        // Known and Down at once: the row still stands when the next one opens.
        await expect
            .poll(() => document.activeElement === within(panel).queryByRole('switch'))
            .toBe(true);
        await userEvent.keyboard(' {ArrowDown} ');
        await expect.poll(() => rows()[0]).toBe('語2');
        expect(opened()).toBe('語1');
        await userEvent.keyboard('{ArrowDown}');
        expect(opened()).toBe('語2');

        // The same rows in another order.
        left = left.toReversed();
        await userEvent.click(screen.getByRole('button', { name: /^Word/ }));
        await expect.poll(() => rows()[0]).toBe('語8');
        await userEvent.click(within(panel).getByRole('switch', { name: 'Known' }));
        await expect.poll(rows).toHaveLength(6);
        await userEvent.keyboard('{ArrowUp}');
        expect(opened()).toBe('語3');
    });

    it('close the panel of a word that is deleted', async () => {
        const { api, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('旅'));
        await screen.findByRole('dialog', { name: 'Word detail' });
        await userEvent.click(await box('Select 旅'));
        await userEvent.click(await button('Delete'));
        await userEvent.click(await button('Delete 1 word'));

        await expect.poll(() => screen.queryByRole('dialog', { name: 'Word detail' })).toBeNull();
        expect(screen.queryByText(/word\.notFound/)).toBeNull();
    });

    it('open the menu of a word with Down, and stay on the word', async () => {
        const { api, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('旅'));
        const panel = await screen.findByRole('dialog', { name: 'Word detail' });

        (await within(panel).findByRole('button', { name: 'Add a Part of speech' })).focus();
        await userEvent.keyboard('{ArrowDown}');
        await screen.findByRole('menuitem', { name: 'Verb' });
        await userEvent.keyboard('{ArrowDown}{ArrowDown}');
        expect(within(panel).getByRole('heading', { name: '旅', hidden: true })).toBeVisible();
    });

    it('make room for the panel in a wide window only', async ({ onTestFinished }) => {
        const { api, projectId } = await setup();
        const { innerWidth, innerHeight } = window;
        onTestFinished(() => browser.viewport(innerWidth, innerHeight));
        await browser.viewport(1400, 750);
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('旅'));
        await screen.findByRole('dialog', { name: 'Word detail' });

        expect([sources(), exporting()]).toEqual([null, null]);
        expect(screen.getByRole('columnheader', { name: 'Known' })).toBeVisible();

        // The panel lies over the table, which keeps the columns of a narrow window.
        await browser.viewport(900, 750);
        await expect.poll(exporting).not.toBeNull();
        expect(sources()).toBeNull();
    });

    it('leave the arrow keys to a field', async () => {
        const { api, projectId } = await setup();
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('旅'));
        const panel = await screen.findByRole('dialog', { name: 'Word detail' });

        await userEvent.click(await within(panel).findByRole('textbox', { name: 'My note' }));
        await userEvent.keyboard('{ArrowDown}{ArrowUp}');
        expect(within(panel).getByRole('heading', { name: '旅' })).toBeVisible();
    });

    it('read the Sources again once a piece is a word', async () => {
        const { api, projectId } = await setup();
        const refresh = vi.spyOn(api.sources, 'refresh');
        renderRoute(`/projects/${projectId}/words`, api);
        await userEvent.click(await button('の'));
        await userEvent.click(await button('Promote to word'));
        const dialog = await screen.findByRole('dialog', { name: 'Promote の to a word?' });
        const before = refresh.mock.calls.length;
        await userEvent.click(within(dialog).getByRole('button', { name: 'Promote to word' }));

        expect(await screen.findByText('Promoted word')).toBeInTheDocument();
        await expect.poll(() => refresh.mock.calls.length).toBe(before + 1);
        expect(refresh.mock.lastCall?.[0]).toMatchObject({ projectId });

        // A Known word changes no text, and a delete does.
        await userEvent.click(await box('Select の'));
        await userEvent.click(await button('Mark Known'));
        await userEvent.click(await button('Mark 1 word Known'));
        await screen.findByText('Marked 1 word Known');
        expect(refresh).toHaveBeenCalledTimes(before + 1);
        await userEvent.keyboard('{Escape}');
        await userEvent.click(screen.getByText(/^All/));
        await userEvent.click(await box('Select の'));
        await userEvent.click(await button('Delete'));
        await userEvent.click(await button('Delete 1 word'));
        await expect.poll(() => refresh.mock.calls.length).toBe(before + 2);
    });

    it('end the Gap words with a line', async () => {
        const { api, projectId } = await setup();
        const { ofProject } = api.coverage;
        renderRoute(`/projects/${projectId}/words`, {
            ...api,
            coverage: {
                ...api.coverage,
                ofProject: async (input, options) => ({
                    ...(await ofProject(input, options)),
                    gapWords: 1
                })
            }
        });

        expect(await screen.findByText(/^Gap words end here/)).toBeInTheDocument();
        screen.getByRole('radio', { name: /^All/ }).click();
        await expect.poll(() => screen.queryByText(/^Gap words end here/)).toBeNull();
    });

    it('export the words that match, one export at a time', async () => {
        const { api, projectId, group } = await setup();
        const first = Promise.withResolvers<{ count: number } | null>();
        const save = vi
            .fn<ApiStub['words']['export']>()
            .mockReturnValueOnce(first.promise)
            .mockResolvedValueOnce({ count: 1 });
        renderRoute(`/projects/${projectId}/words`, {
            ...api,
            words: { ...api.words, export: save }
        });
        await userEvent.click(await button('Search this table'));
        await userEvent.fill(await screen.findByRole('textbox'), '旅');
        await expect.poll(rows).toEqual(['旅']);

        const csv = await button('Export CSV');
        await userEvent.click(csv);
        await expect.poll(() => csv.ariaBusy).toBe('true');
        expect(save.mock.lastCall?.[0]).toEqual({
            scope: { kind: 'project', id: projectId },
            known: 'unknown',
            search: '旅',
            sort: { by: 'occurrences', desc: true },
            name: 'Lantern Street'
        });
        await userEvent.click(csv, { force: true });
        expect(save).toHaveBeenCalledTimes(1);

        // The learner canceled the dialog.
        first.resolve(null);
        await expect.poll(() => csv.ariaBusy).toBeNull();
        expect(screen.queryByText(/^Exported/)).toBeNull();

        await userEvent.click(await button(/^Scope/));
        await userEvent.click(await screen.findByRole('menuitemradio', { name: /^春/ }));
        await userEvent.click(csv);
        await expect.poll(() => save.mock.calls.length).toBe(2);
        expect(save.mock.lastCall?.[0]).toMatchObject({
            scope: { kind: 'group', id: group.id },
            name: '春'
        });
        expect(await screen.findByText('Exported 1 word as CSV')).toBeInTheDocument();
    });

    it('say that the file of an export was not saved', async () => {
        const { api, projectId } = await setup(() => ({
            export: () => Promise.reject(new ORPCError('words.export'))
        }));
        renderRoute(`/projects/${projectId}/words`, api);

        await userEvent.click(await button('Export CSV'));

        expect(await screen.findByText(/^Michigo could not save the file/)).toBeInTheDocument();
    });

    it('say so when a text has none', async () => {
        const { api, projectId } = await setup(() => ({
            list: () => Promise.resolve({ rows: [], total: 0, unrecognized: 0 })
        }));
        renderRoute(`/projects/${projectId}/words`, api);

        expect(await screen.findByText('Every word in this Scope is Known.')).toBeInTheDocument();
        screen.getByRole('radio', { name: /^All/ }).click();
        expect(await screen.findByText('Michigo found no word in this Scope.')).toBeInTheDocument();
    });

    it('name a failure and read again', async () => {
        const list = vi.fn<List>(() => Promise.reject(new ORPCError('storage.failed')));
        const { api, projectId } = await setup(() => ({ list }));
        renderRoute(`/projects/${projectId}/words`, api);

        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent('storage.failed');
        list.mockImplementation(many);
        await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

        expect(await screen.findByText('語0')).toBeInTheDocument();
    });
});

it('lists the words of one Source on its own tab', async () => {
    const { api, list, projectId, source } = await setup();
    renderRoute(`/projects/${projectId}/sources/${source.id}/reader`, api);

    await userEvent.click(await screen.findByRole('link', { name: 'Words' }));

    expect(await screen.findByText('This Source')).toBeVisible();
    await expect.poll(() => lastQuery(list)?.scope).toEqual({ kind: 'source', id: source.id });
    expect(screen.queryByRole('columnheader', { name: /Sources/ })).toBeNull();
});
