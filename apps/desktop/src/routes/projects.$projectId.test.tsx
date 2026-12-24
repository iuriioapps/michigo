import { ORPCError } from '@orpc/client';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { type ApiStub, createApiStub, renderRoute, steps } from '../test/render';

/** A stored Project with one Source, whose word 旅 is Known. */
const withSource = async () => {
    const api = createApiStub();
    const project = await api.projects.create({ name: 'Lantern Street' }, {});
    await api.sources.create({ projectId: project.id, title: '旅の本', text: '旅' }, {});
    await api.words.setKnown({ ids: [2], known: true }, {});

    return { api, project };
};

/** Pastes as a key press does: the event comes first, and the page can take it over. */
const paste = (field: HTMLElement, text: string) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', text);
    const event = new ClipboardEvent('paste', {
        clipboardData,
        bubbles: true,
        cancelable: true
    });
    act(() => {
        field.dispatchEvent(event);
    });

    return event;
};

describe('project route', () => {
    it('opens when a Project card is clicked', async () => {
        const user = userEvent.setup();
        renderRoute('/');

        const grid = await screen.findByRole('list', { name: 'Projects' });
        await user.click(within(grid).getByRole('link', { name: /風の図書館/ }));

        expect(
            await screen.findByRole('heading', { name: '風の図書館', level: 1 })
        ).toHaveAttribute('lang', 'ja');
    });

    it('opens from the sidebar and marks that entry active', async () => {
        const user = userEvent.setup();
        renderRoute('/');

        const sidebar = await screen.findByRole('complementary');
        await user.click(await within(sidebar).findByRole('link', { name: /J-pop lyrics/ }));

        expect(
            await screen.findByRole('heading', { name: 'J-pop lyrics', level: 1 })
        ).toBeInTheDocument();
        expect(within(sidebar).getByRole('link', { name: /J-pop lyrics/ })).toHaveAttribute(
            'aria-current',
            'page'
        );
    });

    it('returns to the grid through the breadcrumb', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi');

        // Scoped to the content pane: the sidebar has a Projects link too.
        const main = await screen.findByRole('main');
        await user.click(await within(main).findByRole('link', { name: 'Projects' }));

        expect(
            await screen.findByRole('heading', { name: 'Projects', level: 1 })
        ).toBeInTheDocument();
    });

    it('says so when the id matches nothing', async () => {
        renderRoute('/projects/does-not-exist');

        expect(
            await screen.findByRole('heading', { name: 'Project not found', level: 1 })
        ).toBeInTheDocument();
    });
});

/** Opens Import in a Project with no Source, and pastes a text. */
const openPaste = async (api: ApiStub, text = '雪の村\n二行目') => {
    const user = userEvent.setup();
    const { id } = await api.projects.create({ name: 'Lantern Street' }, {});
    renderRoute(`/projects/${id}/sources`, api);

    expect(await screen.findByRole('heading', { name: 'No Sources yet' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Import' }));
    await user.click(await screen.findByRole('button', { name: 'Paste text' }));
    await user.fill(await screen.findByRole('textbox', { name: 'Text' }), text);

    return user;
};

describe('the Sources of a stored Project', () => {
    it('adds a pasted text under its first line', async () => {
        const api = createApiStub();
        const create = vi.fn<ApiStub['sources']['create']>(api.sources.create);
        // Wide enough for the Kind column.
        await page.viewport(1400, 800);
        const user = await openPaste({ ...api, sources: { ...api.sources, create } });

        // The dialog fades out after the save, and the second press lands on it.
        await user.dblClick(screen.getByRole('button', { name: 'Add Source' }));

        expect(await screen.findByRole('link', { name: '雪の村' })).toHaveAttribute('lang', 'ja');
        expect(screen.queryByRole('heading', { name: 'No Sources yet' })).toBeNull();
        expect(screen.getByText('Text (pasted)')).toBeInTheDocument();
        expect(await screen.findByText('Added the Source')).toBeInTheDocument();
        await expect.poll(() => screen.queryByRole('textbox', { name: 'Text' })).toBeNull();
        expect(create).toHaveBeenCalledOnce();
        expect(create.mock.calls[0]?.[0]).toMatchObject({
            title: '雪の村',
            text: '雪の村\n二行目'
        });
    });

    it('stays open while the text is read, and says why nothing was saved', async () => {
        const api = createApiStub();
        const { promise, reject } = Promise.withResolvers<never>();
        const create = vi.fn<ApiStub['sources']['create']>().mockReturnValue(promise);
        const user = await openPaste({ ...api, sources: { ...api.sources, create } });
        const submit = screen.getByRole('button', { name: 'Add Source' });

        await user.click(submit);
        expect(await screen.findByText('Reading the text')).toBeInTheDocument();
        await user.keyboard('{Enter}{Escape}');
        // Longer than the fade of a dialog that closes.
        await new Promise(resolve => setTimeout(resolve, 400));
        expect(screen.getByRole('textbox', { name: 'Text' })).toHaveValue('雪の村\n二行目');
        reject(new ORPCError('source.noJapanese'));

        expect(await screen.findByRole('alert')).toHaveTextContent('no Japanese in this text');
        expect(create).toHaveBeenCalledOnce();
        expect(submit).toHaveFocus();
        await user.type(screen.getByRole('textbox', { name: 'Text' }), '朝');
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('puts a long paste in place of the selection at once', async () => {
        await openPaste(createApiStub(), '雪の村');
        const field = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Text' });
        field.setSelectionRange(0, 2);

        const event = paste(field, '朝の市場\r\n'.repeat(2000));

        expect(event.defaultPrevented).toBe(true);
        expect(field).toHaveValue(`${'朝の市場\n'.repeat(2000)}村`);
        expect([field.selectionStart, field.selectionEnd]).toEqual([10_000, 10_000]);
        expect(screen.getByRole('textbox', { name: /Title/ })).toHaveValue('朝の市場');
        // Chromium handles a short one, which Undo can take back.
        expect(paste(field, '夜').defaultPrevented).toBe(false);
    });

    it('forgets a long paste that the learner deletes', async () => {
        const user = await openPaste(createApiStub(), '雪');
        const field = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Text' });
        await user.clear(field);
        paste(field, '朝の市場\n'.repeat(2000));

        await user.clear(field);

        expect(field).toHaveValue('');
        expect(screen.getByRole('textbox', { name: /Title/ })).toHaveValue('');
    });

    it('names any other failure by its code', async () => {
        const api = createApiStub();
        const create = vi
            .fn<ApiStub['sources']['create']>()
            .mockRejectedValue(new ORPCError('tokenizer.stopped'));
        const user = await openPaste({ ...api, sources: { ...api.sources, create } });

        await user.click(screen.getByRole('button', { name: 'Add Source' }));

        expect(await screen.findByRole('alert')).toHaveTextContent('tokenizer.stopped');
    });

    it('refuses a text over the limit before it is sent', async () => {
        const user = await openPaste(createApiStub(), 'あ'.repeat(500_001));

        await user.click(screen.getByRole('button', { name: 'Add Source' }));

        expect(await screen.findByRole('alert')).toHaveTextContent('longer than 500,000');
    });

    it('cuts a long first line between characters, and asks for a title to see', async () => {
        const user = await openPaste(createApiStub(), `${'あ'.repeat(199)}𠮷野家`);
        const title = screen.getByRole('textbox', { name: /Title/ });

        expect(title).toHaveValue('あ'.repeat(199));
        await user.fill(title, '\u200B');
        expect(screen.getByRole('button', { name: 'Add Source' })).toBeDisabled();
    });

    it('shows a failed list with its code, and reads it again', async () => {
        const api = createApiStub();
        const { id } = await api.projects.create({ name: 'Lantern Street' }, {});
        const list = vi
            .fn<ApiStub['sources']['list']>()
            .mockRejectedValueOnce(new ORPCError('storage.failed'))
            .mockResolvedValue([]);
        renderRoute(`/projects/${id}/sources`, { ...api, sources: { ...api.sources, list } });

        expect(await screen.findByRole('alert')).toHaveTextContent('storage.failed');
        await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

        expect(await screen.findByRole('heading', { name: 'No Sources yet' })).toBeVisible();
    });
});

/** A stored Project whose Sources tab is open, with `addFile` to watch or to fail. */
const openStored = async (addFile?: ApiStub['sources']['addFile']) => {
    const api = createApiStub();
    const add = vi.fn<ApiStub['sources']['addFile']>(addFile ?? api.sources.addFile);
    const { id } = await api.projects.create({ name: 'Lantern Street' }, {});
    renderRoute(`/projects/${id}/sources`, { ...api, sources: { ...api.sources, addFile: add } });
    await screen.findByRole('heading', { name: 'No Sources yet' });

    return { id, add, user: userEvent.setup() };
};

const filled = (...names: string[]) => {
    const dataTransfer = new DataTransfer();
    for (const name of names) {
        dataTransfer.items.add(new File(['朝'], name));
    }

    return dataTransfer;
};

/** Whether nothing took the event, so that Chromium does what it always does. */
const drag = (
    type: 'dragenter' | 'dragover' | 'drop',
    dataTransfer: DataTransfer,
    on = screen.getByRole('region', { name: 'Sources' })
) => fireEvent(on, new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }));

/** A stored Project with the group 春, which holds 朝, and with 昼 and 夜 Ungrouped. */
const openGrouped = async (change: (api: ApiStub) => Partial<ApiStub> = () => ({})) => {
    const api = createApiStub();
    const project = await api.projects.create({ name: 'Lantern Street' }, {});
    const place = { projectId: project.id };
    const group = await api.groups.create({ ...place, name: '春' }, {});
    await api.groups.create({ ...place, name: '夏' }, {});
    await api.sources.addFile({ ...place, groupId: group.id, path: '朝.txt' }, {});
    await api.sources.create({ ...place, title: '昼', text: '昼' }, {});
    await api.sources.create({ ...place, title: '夜', text: '夜' }, {});
    renderRoute(`/projects/${project.id}/sources`, { ...api, ...change(api) });
    await screen.findByRole('link', { name: '夜' });

    return { api, place, group, user: userEvent.setup() };
};

/** The first letter of each group and Source, from the top down. */
const order = () =>
    screen
        .getAllByRole('button', { name: /^Menu for/, hidden: true })
        .map(button => button.getAttribute('aria-label')?.replace('Menu for ', ''))
        .join('');

const choose = async (row: string, ...items: string[]) => {
    await userEvent.click(screen.getByRole('button', { name: `Menu for ${row}` }));
    for (const name of items) {
        await userEvent.click(await screen.findByRole('menuitem', { name }));
    }
};

describe('the groups of a stored Project', () => {
    it('take a Source with Move to alone, and show it before it is saved', async () => {
        const saved = Promise.withResolvers<undefined>();
        const { api, place, group } = await openGrouped(({ sources }) => ({
            sources: {
                ...sources,
                move: async (input, options) => {
                    await saved.promise;
                    await sources.move(input, options);
                }
            }
        }));
        expect(order()).toBe('春朝夏昼夜');

        await choose('夜', 'Move to', '春');
        await expect.poll(order).toBe('春朝夜夏昼');
        await choose('夜', 'Move up');
        await expect.poll(order).toBe('春夜朝夏昼');
        saved.resolve(undefined);

        await expect
            .poll(async () =>
                (await api.sources.list(place, {}))
                    .filter(({ groupId }) => groupId === group.id)
                    .map(({ title }) => title)
            )
            .toEqual(['夜', '朝']);
        expect(order()).toBe('春夜朝夏昼');
        // Its counts stand in the row of the group.
        expect(screen.getByRole('meter', { name: 'Coverage of 春' })).toBeInTheDocument();
    });

    it('go back when a move fails, with its code', async () => {
        await openGrouped(({ sources, groups }) => ({
            sources: {
                ...sources,
                move: () => Promise.reject(new ORPCError('source.groupGone'))
            },
            groups: { ...groups, move: () => Promise.reject(new ORPCError('storage.failed')) }
        }));

        await choose('夜', 'Move to', '春');
        expect(await screen.findByText(/source\.groupGone/)).toBeInTheDocument();
        await expect.poll(order).toBe('春朝夏昼夜');
        await choose('夏', 'Move up');

        expect(await screen.findByText(/storage\.failed/)).toBeInTheDocument();
        await expect.poll(order).toBe('春朝夏昼夜');
    });

    it('can be added, renamed, moved and collapsed', async () => {
        const { api, place, user } = await openGrouped();

        await user.click(screen.getByRole('button', { name: 'New group' }));
        await user.fill(screen.getByRole('textbox', { name: 'Name' }), '秋');
        await user.dblClick(screen.getByRole('button', { name: 'Create group' }));
        await expect.poll(order).toBe('春朝夏秋昼夜');
        await expect.poll(() => screen.queryByRole('textbox')).toBeNull();
        await choose('秋', 'Rename');
        expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('秋');
        await user.fill(screen.getByRole('textbox', { name: 'Name' }), '冬');
        await user.click(screen.getByRole('button', { name: 'Save' }));
        await expect.poll(order).toBe('春朝夏冬昼夜');
        await expect.poll(() => screen.queryByRole('textbox')).toBeNull();
        await choose('冬', 'Move up');
        await user.click(screen.getByRole('button', { name: 'Collapse 春' }));

        await expect.poll(order).toBe('春冬夏昼夜');
        await expect
            .poll(() => api.groups.list(place, {}))
            .toMatchObject([{ name: '春', collapsed: true }, { name: '冬' }, { name: '夏' }]);
    });

    it('leave their Sources Ungrouped when they are deleted', async () => {
        const { user } = await openGrouped();

        await choose('春', 'Delete group');
        const dialog = await screen.findByRole('alertdialog', { name: 'Delete the group 春?' });
        expect(dialog).toHaveTextContent('Its 1 Source moves to Ungrouped. No Source is deleted.');
        await user.click(within(dialog).getByRole('button', { name: 'Delete group' }));

        await expect.poll(order).toBe('夏朝昼夜');
        await expect
            .poll(() => document.activeElement)
            .toBe(screen.getByRole('button', { name: 'New group' }));
    });

    it('take a file with Import here, and one dropped on the row', async () => {
        const { api, place, group, user } = await openGrouped();

        await choose('春', 'Import here');
        expect(
            await screen.findByRole('dialog', { name: 'Add Sources to 春' })
        ).toBeInTheDocument();
        await user.upload(screen.getByLabelText('Choose files'), new File(['雨'], '雨.txt'));
        await expect.poll(order).toBe('春朝雨夏昼夜');
        await expect.poll(() => screen.queryByLabelText('Choose files')).toBeNull();

        const target = screen.getByRole('button', { name: 'Menu for 春' }).closest('tr')!;
        const tab = screen.getByRole('region', { name: 'Sources' });
        drag('dragenter', filled('雪.txt'), target);
        drag('dragover', filled('雪.txt'), target);
        expect(tab).not.toHaveAttribute('data-over');
        drag('drop', filled('雪.txt'), target);

        await expect.poll(order).toBe('春朝雨雪夏昼夜');
        const list = await api.sources.list(place, {});
        expect(list.filter(({ groupId }) => groupId === group.id)).toHaveLength(3);
        expect(list).toHaveLength(5);
    });
});

describe('a Source of a stored Project', () => {
    it('gets a new title from its row', async () => {
        const { user } = await openGrouped();

        await choose('昼', 'Rename');
        const field = screen.getByRole('textbox', { name: 'Name' });
        expect(field).toHaveValue('昼');
        await user.fill(field, '正午');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        expect(await screen.findByRole('link', { name: '正午' })).toBeInTheDocument();
    });

    it('goes with its untouched words only when asked, once', async () => {
        const deleted = Promise.withResolvers<undefined>();
        const remove = vi.fn<ApiStub['sources']['delete']>();
        const { api, place, user } = await openGrouped(({ sources }) => ({
            sources: {
                ...sources,
                delete: remove.mockImplementation(async (input, options) => {
                    await deleted.promise;
                    await sources.delete(input, options);
                })
            }
        }));
        const [{ id } = { id: '' }] = await api.sources.list(place, {});

        await choose('朝', 'Delete');
        const box = await screen.findByRole('checkbox', { name: /Also delete 2 words/ });
        expect(screen.getByText(/Your Word Bank does not change/)).toBeInTheDocument();
        await user.click(box);
        expect(screen.getByText(/loses 2 words\. Queued cards lose/)).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Cancel' }));
        await expect.poll(() => screen.queryByRole('alertdialog')).toBeNull();
        await choose('朝', 'Delete');
        expect(await screen.findByRole('checkbox', { name: /2 words/ })).not.toBeChecked();
        await user.click(screen.getByRole('checkbox'));
        const confirm = screen.getByRole('button', { name: 'Delete Source' });
        await user.click(confirm);
        await expect.poll(() => confirm.textContent).toBe('Deleting');
        // The repeat.
        fireEvent.click(confirm);
        deleted.resolve(undefined);

        await expect.poll(order).toBe('春夏昼夜');
        expect(remove).toHaveBeenCalledExactlyOnceWith(
            { id, untouchedWords: true },
            expect.anything()
        );
        await expect
            .poll(() => document.activeElement)
            .toBe(screen.getByRole('button', { name: 'New group' }));
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('stays when its delete fails, and the dialog says why', async () => {
        const { user } = await openGrouped(({ sources }) => ({
            sources: {
                ...sources,
                untouchedWords: () => Promise.reject(new ORPCError('storage.busy')),
                delete: () => Promise.reject(new ORPCError('storage.failed'))
            }
        }));

        await choose('朝', 'Delete');
        expect(await screen.findByText(/storage\.busy/)).toBeInTheDocument();
        expect(screen.queryByRole('checkbox')).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Delete Source' }));

        expect(await screen.findByText(/storage\.failed/)).toBeInTheDocument();
        expect(screen.getByRole('alertdialog')).toBeInTheDocument();
        expect(order()).toBe('春朝夏昼夜');
    });
});

describe('a file for a stored Project', () => {
    it('becomes a Source without a preview, once', async () => {
        const saved = Promise.withResolvers<never>();
        const { id, add, user } = await openStored(() => saved.promise);
        await user.click(screen.getByRole('button', { name: 'Import' }));
        const input = await screen.findByLabelText('Choose files');

        await user.upload(input, new File(['朝'], '朝の市場.txt'));
        expect(await screen.findByText('朝の市場.txt')).toHaveAttribute('lang', 'ja');
        expect(screen.getByRole('button', { name: 'Choose files' })).toHaveAttribute(
            'aria-disabled',
            'true'
        );
        // Nothing closes the dialog or starts another file while this one is read.
        await user.upload(input, new File(['夜'], '夜.txt'));
        fireEvent.click(screen.getByRole('button', { name: 'Paste text' }));
        await user.keyboard('{Escape}');
        await new Promise(resolve => setTimeout(resolve, 400));
        expect(screen.getByRole('dialog')).toBeVisible();
        saved.reject(new ORPCError('source.noJapanese'));

        expect(await screen.findByText(/found no Japanese in/)).toBeVisible();
        expect(add).toHaveBeenCalledOnce();
        expect(add.mock.calls[0]?.[0]).toEqual({ projectId: id, path: '/Texts/朝の市場.txt' });
    });

    it('can be dropped on the Project', async () => {
        const { add } = await openStored();
        const tab = screen.getByRole('region', { name: 'Sources' });

        expect(drag('dragover', filled('朝の市場.txt'))).toBe(false);
        expect(tab).toHaveAttribute('data-over');
        drag('drop', filled('朝の市場.txt'));

        expect(await screen.findByRole('link', { name: '朝の市場' })).toBeInTheDocument();
        expect(tab).not.toHaveAttribute('data-over');
        expect(await screen.findByText('Added the Source')).toBeInTheDocument();
        // The toast is a dialog too.
        await expect.poll(() => screen.queryByLabelText('Choose files')).toBeNull();
        expect(add).toHaveBeenCalledOnce();
    });

    it('takes the next file only when the list shows the first one', async () => {
        const api = createApiStub();
        const { id } = await api.projects.create({ name: 'Lantern Street' }, {});
        const refresh = Promise.withResolvers<undefined>();
        const list = vi.fn<ApiStub['sources']['list']>(api.sources.list);
        renderRoute(`/projects/${id}/sources`, { ...api, sources: { ...api.sources, list } });
        await screen.findByRole('heading', { name: 'No Sources yet' });
        list.mockImplementation(async (input, options) => {
            await refresh.promise;

            return api.sources.list(input, options);
        });

        drag('drop', filled('朝.txt'));
        await expect.poll(() => list.mock.calls.length).toBeGreaterThan(1);

        // The dialog stays, so nobody drops a file that is ignored.
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.queryByText('Added the Source')).toBeNull();
        refresh.resolve(undefined);
        expect(await screen.findByText('Added the Source')).toBeInTheDocument();
        await expect.poll(() => screen.queryByLabelText('Choose files')).toBeNull();
        drag('drop', filled('夜.txt'));
        expect(await screen.findByRole('link', { name: '夜' })).toBeInTheDocument();
    });

    it('takes a drop in the dialog once, and none beside its zone', async () => {
        const { add, user } = await openStored(() =>
            Promise.reject(new ORPCError('source.noJapanese'))
        );
        await user.click(screen.getByRole('button', { name: 'Import' }));
        const dialog = await screen.findByRole('dialog');

        drag('dragover', filled('朝.txt'), dialog);
        drag('drop', filled('朝.txt'), dialog);
        expect(screen.getByRole('region', { name: 'Sources', hidden: true })).not.toHaveAttribute(
            'data-over'
        );
        expect(add).not.toHaveBeenCalled();
        drag('drop', filled('朝.txt'), screen.getByRole('button', { name: 'Choose files' }));

        expect(await screen.findByRole('alert')).toHaveTextContent('found no Japanese in');
        expect(add).toHaveBeenCalledOnce();
    });

    it('ends the highlight when the file leaves the Sources', async () => {
        await openStored();
        const tab = screen.getByRole('region', { name: 'Sources' });
        const leave = (relatedTarget: Element) =>
            fireEvent(tab, new DragEvent('dragleave', { bubbles: true, relatedTarget }));
        drag('dragover', filled('朝.txt'));

        leave(screen.getByRole('button', { name: 'Import' }));
        expect(tab).toHaveAttribute('data-over');
        leave(document.body);
        expect(tab).not.toHaveAttribute('data-over');
    });

    it('refuses a file that is not on the disk', async () => {
        const path = vi.spyOn(window.michigo, 'getPathForFile').mockReturnValue('');
        const { add } = await openStored();

        drag('drop', filled('朝.txt'));

        expect(await screen.findByText(/could not read any text from/)).toBeInTheDocument();
        expect(add).not.toHaveBeenCalled();
        path.mockRestore();
    });

    it('leaves a dragged text alone', async () => {
        const { add } = await openStored();
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add('朝', 'text/plain');
        const tab = screen.getByRole('region', { name: 'Sources' });

        expect(drag('dragover', dataTransfer)).toBe(true);
        drag('drop', dataTransfer);

        expect(tab).not.toHaveAttribute('data-over');
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(add).not.toHaveBeenCalled();
    });

    it.each([
        [['Season 1.rar'], /reads zip archives only/],
        [['a.txt', 'Season 1.7z'], /reads zip archives only/]
    ])('refuses %s before main reads it', async (names, message) => {
        const { add } = await openStored();

        drag('drop', filled(...names));

        expect(await screen.findByText(message)).toBeInTheDocument();
        expect(add).not.toHaveBeenCalled();
    });

    it.each([
        ['source.format', /does not read the format of/],
        ['source.unreadable', /could not read any text from/],
        ['source.tooLong', /too long for one Source/],
        ['source.fileTooLarge', /is over 20 MB/],
        ['tokenizer.stopped', /tokenizer\.stopped/]
    ])('says why main refused it with %s, and takes the next one', async (code, message) => {
        const { user, add } = await openStored(() => Promise.reject(new ORPCError(code)));
        drag('drop', filled('朝.txt'));
        expect(await screen.findByText(message)).toBeInTheDocument();

        await user.upload(screen.getByLabelText('Choose files'), new File(['夜'], '夜.txt'));

        await expect.poll(() => add.mock.calls.length).toBe(2);
        expect(await screen.findByText(message)).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Cancel' }));
        await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
        // The old failure says nothing about the next import.
        await user.click(screen.getByRole('button', { name: 'Import' }));
        await screen.findByRole('dialog');
        expect(screen.queryByText(message)).toBeNull();
    });
});

describe('project tabs', () => {
    it('opens on the Sources tab and moves between tabs', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi');

        const tabs = await screen.findByRole('navigation', { name: 'Project' });

        await expect
            .poll(() => within(tabs).getByRole('link', { name: 'Sources' }))
            .toHaveAttribute('aria-current', 'page');

        await user.click(within(tabs).getByRole('link', { name: 'Grammar' }));

        await expect
            .poll(() => within(tabs).getByRole('link', { name: 'Grammar' }))
            .toHaveAttribute('aria-current', 'page');
    });

    it('opens the Settings tab from Change the target in the coverage details', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi');

        await user.click(await screen.findByRole('button', { name: /Show the details/ }));
        await user.click(await screen.findByRole('button', { name: 'Change the target' }));

        await expect
            .poll(() => screen.getByRole('link', { name: 'Settings', current: 'page' }))
            .toBeVisible();
    });

    it('shows a Source with its Project and group in the breadcrumb', async () => {
        renderRoute('/projects/hoshi/sources/s2e02');

        expect(
            await screen.findByRole('heading', { name: '第12話 静かな湖', level: 1 })
        ).toHaveAttribute('lang', 'ja');
        // Scoped to the content pane: the sidebar lists the Project too.
        expect(
            within(screen.getByRole('main')).getByRole('link', { name: '星降る森の旅人' })
        ).toHaveAttribute('href', '/projects/hoshi/sources');
        expect(screen.getByText('Season 2')).toBeVisible();
    });

    it('says so when the Source matches nothing', async () => {
        renderRoute('/projects/hoshi/sources/nope');

        expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeVisible();
    });

    it('draws the whole underline of the current tab inside the tab row', async () => {
        renderRoute('/projects/hoshi');

        const tabs = await screen.findByRole('navigation', { name: 'Project' });
        const current = await within(tabs).findByRole('link', { current: 'page' });

        // The row scrolls sideways only, so nothing of the tab may reach below it.
        expect(tabs.scrollHeight).toBe(tabs.clientHeight);
        expect(current.getBoundingClientRect().bottom).toBeLessThanOrEqual(
            tabs.getBoundingClientRect().bottom
        );
        expect(getComputedStyle(current).borderBottomWidth).toBe('2px');
    });

    it('keeps the title readable in a narrow window', async () => {
        // The 1100 px window at 200% zoom.
        await page.viewport(550, 750);

        try {
            renderRoute('/projects/hoshi');

            const title = await screen.findByRole('heading', { level: 1 });

            // The whole title shows: the meter wraps under it instead of squeezing it.
            expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth);
            expect(title.clientWidth).toBeGreaterThan(0);
            expect(
                within(screen.getByRole('navigation', { name: 'Project' })).getByRole('link', {
                    name: 'Settings'
                })
            ).toBeInTheDocument();
        } finally {
            await page.viewport(1100, 750);
        }
    });

    it('opens a Source from its title in the Sources tab', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources');

        expect(await screen.findByRole('heading', { name: 'Sources', level: 2 })).toBeVisible();

        await user.click(await screen.findByRole('link', { name: /第2話 魔法の花畑/ }));

        expect(
            await screen.findByRole('heading', { name: '第2話 魔法の花畑', level: 1 })
        ).toHaveAttribute('lang', 'ja');
    });

    it('adds a group with New group', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/kaze/sources');

        await user.click(await screen.findByRole('button', { name: 'New group' }));
        await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Short stories');
        await user.click(screen.getByRole('button', { name: 'Create group' }));

        expect(await screen.findByRole('row', { name: /Short stories/ })).toBeVisible();
    });

    it('renames a Source, starting from its current title', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/jpop/sources');

        await user.click(await screen.findByRole('button', { name: 'Menu for 海辺の歌' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Rename' }));

        const name = screen.getByRole('textbox', { name: 'Name' });

        expect(name).toHaveValue('海辺の歌');

        await user.clear(name);
        await user.type(name, '海辺の歌 (live)');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        expect(await screen.findByRole('link', { name: /海辺の歌 \(live\)/ })).toBeVisible();
    });

    it('deletes a Source after the confirm dialog', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/jpop/sources');

        await user.click(await screen.findByRole('button', { name: 'Menu for 夜明けの歌' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));

        const dialog = await screen.findByRole('alertdialog', { name: 'Delete 夜明けの歌?' });

        expect(within(dialog).getByText('夜明けの歌')).toHaveAttribute('lang', 'ja');

        await user.click(within(dialog).getByRole('button', { name: 'Delete Source' }));

        await expect
            .poll(() => screen.queryByRole('link', { name: /夜明けの歌/ }))
            .not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: /海辺の歌/ })).toBeVisible();
    });

    it('moves a Source with its row menu', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/jpop/sources');

        await user.click(await screen.findByRole('button', { name: 'Menu for 夜明けの歌' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Move down' }));

        const titles = screen.getAllByRole('link', { name: /の歌/ }).map(link => link.textContent);

        expect(titles).toEqual(['海辺の歌', '夜明けの歌']);
    });

    it('deletes a group and moves its Sources to Ungrouped', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources');

        await user.click(await screen.findByRole('button', { name: 'Menu for Season 2' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Delete group' }));

        const dialog = await screen.findByRole('alertdialog', {
            name: 'Delete the group Season 2?'
        });

        await expect
            .poll(() =>
                within(dialog).getByText('Its 3 Sources move to Ungrouped. No Source is deleted.')
            )
            .toBeVisible();

        await user.click(within(dialog).getByRole('button', { name: 'Delete group' }));

        await expect
            .poll(() => screen.queryByRole('button', { name: 'Menu for Season 2' }))
            .toBeNull();
        const rows = screen.getAllByRole('row').map(row => row.textContent);
        const moved = rows.findIndex(text => text?.includes('第13話 雨の日の約束'));

        expect(moved).toBeGreaterThan(rows.findIndex(text => text?.startsWith('Ungrouped')));
        await expect
            .poll(() => document.activeElement)
            .toBe(screen.getByRole('button', { name: 'New group' }));
    });

    it('shows the empty state once the last Source is deleted', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/kaze/sources');

        await user.click(await screen.findByRole('button', { name: 'Menu for 言葉の国' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
        await user.click(await screen.findByRole('button', { name: 'Delete Source' }));

        expect(
            await screen.findByRole('heading', { name: 'No Sources yet', level: 3 })
        ).toBeVisible();
    });

    it('shows the Sources of the Project that opens next', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources');

        await screen.findByRole('link', { name: /第1話/ });
        await user.click(
            await within(screen.getByRole('complementary')).findByRole('link', {
                name: /J-pop lyrics/
            })
        );

        expect(await screen.findByRole('link', { name: /夜明けの歌/ })).toBeVisible();
        expect(screen.queryByRole('link', { name: /第1話/ })).not.toBeInTheDocument();
    });

    it('returns focus to the row menu after Cancel', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/jpop/sources');

        const menu = await screen.findByRole('button', { name: 'Menu for 夜明けの歌' });
        await user.click(menu);
        await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
        await user.click(await screen.findByRole('button', { name: 'Cancel' }));

        await expect.poll(() => document.activeElement).toBe(menu);
    });

    it('keeps focus on the row menu after Rename and after Move down', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/jpop/sources');

        await user.click(await screen.findByRole('button', { name: 'Menu for 海辺の歌' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Rename' }));
        await user.type(screen.getByRole('textbox', { name: 'Name' }), '!');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        // The renamed row's menu carries the new name; it is the same button, so focus stays on it.
        await expect
            .poll(() => document.activeElement?.getAttribute('aria-label'))
            .toBe('Menu for 海辺の歌!');

        await user.click(screen.getByRole('button', { name: 'Menu for 夜明けの歌' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Move down' }));

        await expect
            .poll(() => document.activeElement?.getAttribute('aria-label'))
            .toBe('Menu for 夜明けの歌');
    });

    it('shows the Project target in Settings, and the global one as a placeholder', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/jpop/settings');

        const target = await screen.findByRole('textbox', { name: 'Coverage target' });

        expect(target).toHaveValue('90');

        await user.click(screen.getByRole('button', { name: 'Use the global target' }));

        expect(target).toHaveValue('');
        expect(target).toHaveAttribute('placeholder', '95%');
        // The button disabled itself, so focus went on to the field.
        expect(target).toHaveFocus();
        // J-pop lyrics counts the average of its Sources.
        expect(screen.getByRole('radio', { name: /Average/ })).toBeChecked();
    });

    it('saves a new name on Enter and on leaving the field, and never an empty one', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const { id } = await stub.projects.create({ name: 'Lantern Street' }, {});
        const rename = vi
            .fn<typeof stub.projects.rename>()
            .mockImplementation(stub.projects.rename);
        renderRoute(
            `/projects/${id}/settings`,
            createApiStub({ projects: { ...stub.projects, rename } })
        );
        const field = await screen.findByRole('textbox', { name: 'Name' });

        await user.fill(field, ' 灯りの通り ');
        await user.keyboard('{Enter}');

        expect(await screen.findByRole('heading', { name: '灯りの通り', level: 1 })).toBeVisible();
        const recent = screen.getByRole('navigation', { name: 'Recent projects' });
        expect(await within(recent).findByRole('link', { name: '灯りの通り' })).toBeVisible();

        await user.fill(field, 'Lantern Road');
        await user.tab();
        expect(
            await screen.findByRole('heading', { name: 'Lantern Road', level: 1 })
        ).toBeVisible();

        await user.fill(field, '  ');
        await user.tab();
        await expect.element(field).toHaveValue('Lantern Road');
        expect(rename.mock.calls.map(([input]) => input.name)).toEqual([
            '灯りの通り',
            'Lantern Road'
        ]);
    });

    it('shows the code and keeps the typed name when a rename fails', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const { id } = await stub.projects.create({ name: 'Lantern Street' }, {});
        const rename = vi
            .fn<typeof stub.projects.rename>()
            .mockRejectedValue(new ORPCError('storage.failed'));
        renderRoute(
            `/projects/${id}/settings`,
            createApiStub({ projects: { ...stub.projects, rename } })
        );
        const field = await screen.findByRole('textbox', { name: 'Name' });

        await user.fill(field, 'Lantern Road');
        await user.keyboard('{Enter}');

        expect(await screen.findByText(/storage\.failed/)).toBeInTheDocument();
        expect(field).toHaveValue('Lantern Road');
        expect(screen.getByRole('heading', { name: 'Lantern Street', level: 1 })).toBeVisible();
    });

    it('reports a rename that fails after the learner opened another tab', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const { id } = await stub.projects.create({ name: 'Lantern Street' }, {});
        const saved = Promise.withResolvers<never>();
        renderRoute(
            `/projects/${id}/settings`,
            createApiStub({ projects: { ...stub.projects, rename: () => saved.promise } })
        );
        const field = await screen.findByRole('textbox', { name: 'Name' });

        await user.fill(field, 'Lantern Road');
        await user.click(screen.getByRole('link', { name: 'Words' }));
        await expect.element(field).not.toBeInTheDocument();
        saved.reject(new ORPCError('storage.failed'));

        expect(await screen.findByText(/storage\.failed/)).toBeInTheDocument();
    });

    it('saves once for Enter and then Tab, and shows that it is busy', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const { id } = await stub.projects.create({ name: 'Lantern Street' }, {});
        const saved = Promise.withResolvers<void>();
        const rename = vi.fn<typeof stub.projects.rename>().mockReturnValue(saved.promise);
        renderRoute(
            `/projects/${id}/settings`,
            createApiStub({ projects: { ...stub.projects, rename } })
        );
        const field = await screen.findByRole('textbox', { name: 'Name' });

        expect(field).toHaveAttribute('maxlength', '200');
        await user.fill(field, 'Lantern Road');
        await user.keyboard('{Enter}');
        await expect.element(field).toHaveAttribute('aria-busy', 'true');
        await user.tab();

        saved.resolve();
        // A second save would run now, and keep the field busy until it ends.
        await expect.element(field).not.toHaveAttribute('aria-busy');
        expect(rename).toHaveBeenCalledTimes(1);
    });

    it('saves two quick edits in order', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const { id } = await stub.projects.create({ name: 'Lantern Street' }, {});
        const first = Promise.withResolvers<void>();
        const rename = vi
            .fn<typeof stub.projects.rename>()
            .mockReturnValueOnce(first.promise)
            .mockResolvedValue(undefined);
        renderRoute(
            `/projects/${id}/settings`,
            createApiStub({ projects: { ...stub.projects, rename } })
        );
        const field = await screen.findByRole('textbox', { name: 'Name' });

        await user.fill(field, 'Lantern Road');
        await user.keyboard('{Enter}');
        await user.fill(field, 'Lantern Street');
        await user.keyboard('{Enter}');
        expect(rename).toHaveBeenCalledTimes(1);
        first.resolve();

        await expect
            .poll(() => rename.mock.calls.map(([input]) => input.name))
            .toEqual(['Lantern Road', 'Lantern Street']);
        await expect.element(field).toHaveValue('Lantern Street');
    });

    it('shows a name whose save ends after the learner came back, and does not undo it', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const { id } = await stub.projects.create({ name: 'Lantern Street' }, {});
        const saved = Promise.withResolvers<void>();
        const rename = vi.fn<typeof stub.projects.rename>().mockReturnValue(saved.promise);
        renderRoute(
            `/projects/${id}/settings`,
            createApiStub({ projects: { ...stub.projects, rename } })
        );
        const tabs = await screen.findByRole('navigation', { name: 'Project' });

        await user.fill(await screen.findByRole('textbox', { name: 'Name' }), 'Lantern Road');
        await user.click(within(tabs).getByRole('link', { name: 'Words' }));
        await user.click(within(tabs).getByRole('link', { name: 'Settings' }));
        const field = await screen.findByRole('textbox', { name: 'Name' });
        expect(field).toHaveValue('Lantern Street');
        saved.resolve();

        await expect.element(field).toHaveValue('Lantern Road');
        await user.click(field);
        await user.tab();
        expect(rename).toHaveBeenCalledTimes(1);
    });

    it('does not save on the Enter that picks an IME candidate', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const { id } = await stub.projects.create({ name: 'Lantern Street' }, {});
        const rename = vi
            .fn<typeof stub.projects.rename>()
            .mockImplementation(stub.projects.rename);
        renderRoute(
            `/projects/${id}/settings`,
            createApiStub({ projects: { ...stub.projects, rename } })
        );
        const field = await screen.findByRole('textbox', { name: 'Name' });

        await user.fill(field, 'あか');
        fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
        await user.fill(field, '赤');
        await user.keyboard('{Enter}');

        await expect.poll(() => rename.mock.calls.map(([input]) => input.name)).toEqual(['赤']);
    });

    it('saves how a stored Project counts and its own target', async () => {
        const user = userEvent.setup();
        const { api, project } = await withSource();
        renderRoute(`/projects/${project.id}/settings`, api);
        const target = await screen.findByRole('textbox', { name: 'Coverage target' });
        await expect.poll(() => target.hasAttribute('disabled')).toBe(false);
        const saved = async () => api.coverage.ofProject({ id: project.id }, {});

        await user.click(screen.getByRole('radio', { name: /Average/ }));
        await expect.poll(saved).toMatchObject({ counting: 'average' });

        await user.fill(target, '８０%');
        await user.keyboard('{Enter}');
        await expect.poll(saved).toMatchObject({ target: 80, targetSetOn: 'project' });
        await expect.poll(() => target).toHaveValue('80');
        // The rings of the header follow.
        expect(
            await screen.findByRole('button', { name: /The target is 80%/ })
        ).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Use the global target' }));
        await expect.poll(saved).toMatchObject({ target: 95, targetSetOn: 'global' });
        expect(screen.getByRole('radio', { name: /Average/ })).toBeChecked();
    });

    it.each(['0', '101', '9.5', 'many'])('refuses the Coverage target %s', async text => {
        const user = userEvent.setup();
        const { api, project } = await withSource();
        const setOptions = vi.fn<ApiStub['coverage']['setOptions']>(api.coverage.setOptions);
        renderRoute(`/projects/${project.id}/settings`, {
            ...api,
            coverage: { ...api.coverage, setOptions }
        });
        const target = await screen.findByRole('textbox', { name: 'Coverage target' });
        await expect.poll(() => target.hasAttribute('disabled')).toBe(false);

        await user.fill(target, text);
        await user.tab();

        expect(await screen.findByText('Enter a whole number from 1 to 100')).toBeVisible();
        expect(target).toHaveAttribute('aria-invalid', 'true');
        expect(setOptions).not.toHaveBeenCalled();
    });

    it('saves a target when the field loses the focus, and keeps it while another save runs', async () => {
        const user = userEvent.setup();
        const { api, project } = await withSource();
        const waiting: (() => void)[] = [];
        const setOptions = vi.fn<ApiStub['coverage']['setOptions']>(async (...call) => {
            await new Promise<void>(resolve => {
                waiting.push(resolve);
            });

            return api.coverage.setOptions(...call);
        });
        renderRoute(`/projects/${project.id}/settings`, {
            ...api,
            coverage: { ...api.coverage, setOptions }
        });
        const target = await screen.findByRole('textbox', { name: 'Coverage target' });
        await user.fill(target, '80');
        // Enter picks a candidate of the IME here.
        fireEvent.keyDown(target, { key: 'Enter', isComposing: true });
        expect(setOptions).not.toHaveBeenCalled();

        await user.click(screen.getByRole('radio', { name: /Average/ }));
        await expect.poll(() => waiting.length).toBe(1);
        const shown: unknown[] = [];
        const observer = new MutationObserver(() => {
            shown.push(target.getAttribute('value'));
        });
        observer.observe(document.body, { subtree: true, attributes: true, childList: true });
        waiting[0]?.();
        await expect.poll(() => waiting.length).toBe(2);
        expect(target).toHaveValue('80');
        expect(screen.getByRole('radio', { name: /Average/ })).toBeChecked();
        waiting[1]?.();

        await expect
            .poll(async () => api.coverage.ofProject({ id: project.id }, {}))
            .toMatchObject({ target: 80, counting: 'average' });
        observer.disconnect();
        expect(new Set(shown)).toEqual(new Set(['80']));
        expect(setOptions).toHaveBeenCalledTimes(2);
    });

    it('goes back to the saved target when a save fails', async () => {
        const user = userEvent.setup();
        const { api, project } = await withSource();
        await api.coverage.setOptions({ projectId: project.id, target: 80 }, {});
        renderRoute(`/projects/${project.id}/settings`, {
            ...api,
            coverage: {
                ...api.coverage,
                setOptions: () => Promise.reject(new ORPCError('storage.failed'))
            }
        });
        const target = await screen.findByRole('textbox', { name: 'Coverage target' });

        await user.click(screen.getByRole('button', { name: 'Use the global target' }));

        expect(await screen.findByText(/storage\.failed/)).toBeInTheDocument();
        await expect.poll(() => target).toHaveValue('80');
        expect(screen.getByRole('button', { name: 'Use the global target' })).toBeEnabled();
    });

    it('goes back to the saved way of counting when a save fails', async () => {
        const user = userEvent.setup();
        const { api, project } = await withSource();
        renderRoute(`/projects/${project.id}/settings`, {
            ...api,
            coverage: {
                ...api.coverage,
                setOptions: () => Promise.reject(new ORPCError('storage.failed'))
            }
        });
        const average = await screen.findByRole('radio', { name: /Average/ });
        await expect.poll(() => average.getAttribute('aria-disabled')).not.toBe('true');

        await user.click(average);

        expect(await screen.findByText(/storage\.failed/)).toBeInTheDocument();
        await expect.poll(() => screen.getByRole('radio', { name: /Pooled/ })).toBeChecked();
    });

    it('names what Delete Project takes along, and Cancel keeps it', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/settings');

        await user.click(await screen.findByRole('button', { name: 'Delete Project' }));

        const dialog = await screen.findByRole('alertdialog', { name: 'Delete 星降る森の旅人?' });

        expect(
            within(dialog).getByText('This deletes 9 Sources and 4 Word Lists of this Project.')
        ).toBeInTheDocument();
        expect(within(dialog).getByText('They hold 199 words.')).toBeInTheDocument();
        await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

        await expect.poll(() => screen.queryByRole('alertdialog')).toBeNull();
        expect(screen.getByRole('button', { name: 'Delete Project' })).toHaveFocus();
    });

    it('deletes the Project for real, returns to Projects and drops it from the sidebar', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const { id } = await stub.projects.create({ name: 'Lantern Street' }, {});
        const { router } = renderRoute(`/projects/${id}/settings`, stub);

        await user.click(await screen.findByRole('button', { name: 'Delete Project' }));
        const dialog = await screen.findByRole('alertdialog', { name: 'Delete Lantern Street?' });
        expect(
            within(dialog).getByText('This deletes 0 Sources and 2 Word Lists of this Project.')
        ).toBeInTheDocument();
        // No words are stored for it, so there is nothing to offer.
        expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument();
        await user.click(within(dialog).getByRole('button', { name: 'Delete Project' }));

        expect(
            await screen.findByRole('heading', { name: 'Projects', level: 1 })
        ).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/');
        expect(screen.queryByText('Lantern Street')).not.toBeInTheDocument();
        const add = within(screen.getByRole('main')).getByRole('button', { name: 'New Project' });
        await expect.poll(() => document.activeElement).toBe(add);
    });

    it('drops the Project even when the list cannot be read again, and Back does not open it', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const { id } = await stub.projects.create({ name: 'Lantern Street' }, {});
        const list = vi.fn<typeof stub.projects.list>().mockImplementation(stub.projects.list);
        const { router } = renderRoute(
            '/',
            createApiStub({ projects: { ...stub.projects, list } })
        );
        const grid = await screen.findByRole('list', { name: 'Projects' });
        await user.click(await within(grid).findByRole('link', { name: /Lantern Street/ }));
        const tabs = await screen.findByRole('navigation', { name: 'Project' });
        await user.click(within(tabs).getByRole('link', { name: 'Settings' }));
        await user.click(await screen.findByRole('button', { name: 'Delete Project' }));
        list.mockRejectedValue(new ORPCError('storage.stopped'));
        const dialog = await screen.findByRole('alertdialog');
        await user.click(within(dialog).getByRole('button', { name: 'Delete Project' }));

        expect(await screen.findByText('3 Projects, 12 Sources')).toBeVisible();
        expect(screen.queryByText('Lantern Street')).not.toBeInTheDocument();

        router.history.back();

        expect(await screen.findByRole('heading', { name: 'Project not found' })).toBeVisible();
        expect(router.state.location.pathname).toBe(`/projects/${id}/sources`);
    });

    it('stays open and sends one delete while the first is pending', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const remove = vi
            .fn<typeof stub.projects.delete>()
            .mockReturnValue(new Promise(() => undefined));
        const { id } = await stub.projects.create({ name: 'Lantern Street' }, {});
        renderRoute(
            `/projects/${id}/settings`,
            createApiStub({ projects: { ...stub.projects, delete: remove } })
        );

        await user.click(await screen.findByRole('button', { name: 'Delete Project' }));
        const dialog = await screen.findByRole('alertdialog');
        await user.click(within(dialog).getByRole('button', { name: 'Delete Project' }));
        const busy = await within(dialog).findByRole('button', { name: 'Deleting' });
        await user.keyboard('{Enter}{Escape}');

        expect(busy).toHaveAttribute('aria-busy', 'true');
        expect(remove).toHaveBeenCalledOnce();
        expect(dialog).toBeVisible();
    });

    it('keeps the Project when the delete fails, and shows the code in the dialog', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const remove = vi
            .fn<typeof stub.projects.delete>()
            .mockRejectedValue(new ORPCError('storage.failed'));
        const { id } = await stub.projects.create({ name: 'Lantern Street' }, {});
        renderRoute(
            `/projects/${id}/settings`,
            createApiStub({ projects: { ...stub.projects, delete: remove } })
        );

        await user.click(await screen.findByRole('button', { name: 'Delete Project' }));
        const dialog = await screen.findByRole('alertdialog');
        await user.click(within(dialog).getByRole('button', { name: 'Delete Project' }));

        expect(await within(dialog).findByRole('alert')).toHaveTextContent('storage.failed');
        // The open dialog hides the page from assistive technology.
        expect(
            screen.getByRole('heading', { name: 'Lantern Street', level: 1, hidden: true })
        ).toBeVisible();

        // Asked again later, the old failure says nothing.
        await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
        await expect.poll(() => screen.queryByRole('alertdialog')).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Delete Project' }));
        await screen.findByRole('alertdialog');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
});

describe('the Coverage of a stored Project', () => {
    it('stands in the header and in the row of each Source', async () => {
        const { api, project } = await withSource();
        renderRoute(`/projects/${project.id}/sources`, api);

        expect(await screen.findByRole('button', { name: /^50\.0% Coverage/ })).toBeVisible();
        const row = (await screen.findByRole('link', { name: '旅の本' })).closest('tr')!;
        const cells = () =>
            within(row)
                .getAllByRole('cell')
                .map(cell => cell.textContent);
        await expect
            .poll(() => cells().slice(-5))
            .toEqual([expect.stringContaining('50%'), '3', '2', '2', '']);
    });

    it('names one error for the rows, and Try again counts them', async () => {
        const user = userEvent.setup();
        const { api, project } = await withSource();
        const inProject = vi
            .fn<ApiStub['coverage']['inProject']>(api.coverage.inProject)
            .mockRejectedValueOnce(new ORPCError('storage.failed'));
        renderRoute(`/projects/${project.id}/sources`, {
            ...api,
            coverage: { ...api.coverage, inProject }
        });

        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent('storage.failed');
        await user.click(within(alert).getByRole('button', { name: 'Try again' }));

        const row = (await screen.findByRole('link', { name: '旅の本' })).closest('tr')!;
        expect(await within(row).findByText('50%')).toBeVisible();
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('stands on the card of the Project', async () => {
        const { api } = await withSource();
        renderRoute('/', api);

        const card = await within(await screen.findByRole('main')).findByRole('link', {
            name: /Lantern Street/
        });
        await expect.poll(() => card.textContent).toContain('50.0%');
        expect(card).toHaveTextContent('1 Source');
    });

    it('names the error when Coverage cannot be counted', async () => {
        const { api, project } = await withSource();
        renderRoute(`/projects/${project.id}/words`, {
            ...api,
            coverage: {
                ...api.coverage,
                ofProject: () => Promise.reject(new ORPCError('storage.failed'))
            }
        });

        expect(await screen.findByRole('alert')).toHaveTextContent('storage.failed');
    });

    it('deletes the untouched words with the Project only when asked', async () => {
        const user = userEvent.setup();
        const { api, project } = await withSource();
        const remove = vi
            .fn<ApiStub['projects']['delete']>(api.projects.delete)
            .mockRejectedValueOnce(new ORPCError('storage.failed'));
        renderRoute(`/projects/${project.id}/settings`, {
            ...api,
            projects: { ...api.projects, delete: remove }
        });
        await user.click(await screen.findByRole('button', { name: 'Delete Project' }));
        const dialog = within(await screen.findByRole('alertdialog'));
        const option = await dialog.findByRole('checkbox', { name: /^Also delete 1 word that/ });
        expect(option).not.toBeChecked();
        expect(dialog.getByText('Your Word Bank does not change.')).toBeInTheDocument();

        await user.click(dialog.getByRole('button', { name: 'Delete Project' }));
        await dialog.findByRole('alert');
        await user.click(option);
        expect(dialog.getByText('Your Word Bank loses 1 word.')).toBeInTheDocument();
        await user.click(dialog.getByRole('button', { name: 'Delete Project' }));

        await expect.poll(() => remove.mock.calls.length).toBe(2);
        expect(remove.mock.calls.map(([input]) => input)).toEqual([
            { id: project.id, untouchedWords: false },
            { id: project.id, untouchedWords: true }
        ]);
    });

    it('says that it still counts the words, and starts unticked each time', async () => {
        const user = userEvent.setup();
        const { api, project } = await withSource();
        const count = Promise.withResolvers<number>();
        const removing = Promise.withResolvers<undefined>();
        renderRoute(`/projects/${project.id}/settings`, {
            ...api,
            projects: {
                ...api.projects,
                untouchedWords: () => count.promise,
                delete: () => removing.promise
            }
        });
        const open = async () => {
            await user.click(await screen.findByRole('button', { name: 'Delete Project' }));

            return within(await screen.findByRole('alertdialog'));
        };
        let dialog = await open();
        expect(dialog.getByRole('checkbox', { name: /^Counting/ })).toHaveAttribute(
            'aria-disabled',
            'true'
        );
        count.resolve(2);
        await user.click(await dialog.findByRole('checkbox', { name: /^Also delete 2 words/ }));
        await user.click(dialog.getByRole('button', { name: 'Cancel' }));
        await expect.poll(() => screen.queryByRole('alertdialog')).toBeNull();

        dialog = await open();
        const option = dialog.getByRole('checkbox', { name: /^Also delete 2 words/ });
        expect(option).not.toBeChecked();

        await user.click(dialog.getByRole('button', { name: 'Delete Project' }));
        await expect.poll(() => option).toHaveAttribute('aria-disabled', 'true');
    });

    it('keeps the focus in the dialog when the words are counted again', async () => {
        const user = userEvent.setup();
        const { api, project } = await withSource();
        const untouchedWords = vi
            .fn<ApiStub['projects']['untouchedWords']>(api.projects.untouchedWords)
            .mockRejectedValueOnce(new ORPCError('storage.failed'));
        renderRoute(`/projects/${project.id}/settings`, {
            ...api,
            projects: { ...api.projects, untouchedWords }
        });
        await user.click(await screen.findByRole('button', { name: 'Delete Project' }));
        const popup = await screen.findByRole('alertdialog');
        await user.click(await within(popup).findByRole('button', { name: 'Try again' }));

        await within(popup).findByRole('checkbox', { name: /^Also delete 1 word/ });
        expect(within(popup).queryByRole('alert')).toBeNull();
        expect(popup.contains(document.activeElement)).toBe(true);
    });

    it('counts no Sources in a sentence when it does not know how many there are', async () => {
        const { api, project } = await withSource();
        const coverage = {
            ...api.coverage,
            ofProject: () => Promise.reject(new ORPCError('storage.failed'))
        };
        renderRoute(`/projects/${project.id}/settings`, { ...api, coverage });
        expect(await screen.findByText(/^This deletes all Sources and/)).toBeVisible();
    });

    it('names one error on the Projects page, and Try again counts every Project', async () => {
        const user = userEvent.setup();
        const { api } = await withSource();
        await api.projects.create({ name: 'Lyrics' }, {});
        const ofProject = vi
            .fn<ApiStub['coverage']['ofProject']>(api.coverage.ofProject)
            .mockRejectedValueOnce(new ORPCError('storage.failed'))
            .mockRejectedValueOnce(new ORPCError('storage.failed'));
        renderRoute('/', { ...api, coverage: { ...api.coverage, ofProject } });

        const alert = await screen.findByRole('alert');
        const main = within(screen.getByRole('main'));
        // A part of the Sources is no total.
        expect(main.getByText('5 Projects')).toBeVisible();
        await user.click(within(alert).getByRole('button', { name: 'Try again' }));

        await expect
            .poll(() => main.getByRole('link', { name: /Lyrics/ }).textContent)
            .toContain('0 Sources');
        const card = main.getByRole('link', { name: /Lantern Street/ });
        expect(card).toHaveTextContent('1 Source');
        expect(card).toHaveTextContent('3 words, 2 unknown (1 Unrecognized)');
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it.each(['words', 'grammar'])('says that the %s tab has no list yet', async tab => {
        const { api, project } = await withSource();
        renderRoute(`/projects/${project.id}/${tab}`, api);

        expect(await screen.findByRole('heading', { name: 'Not available yet' })).toBeVisible();
    });
});

const outdatedId = crypto.randomUUID();

/** Opens a stored Project whose Sources main reads again in `refresh`. */
const openOutdated = async (refresh: ApiStub['sources']['refresh']) => {
    const api = createApiStub();
    const project = await api.projects.create({ name: 'Lantern Street' }, {});
    const list = vi.fn<ApiStub['sources']['list']>(api.sources.list);
    const stop = vi.fn<ApiStub['sources']['stopRefresh']>(api.sources.stopRefresh);
    renderRoute(`/projects/${project.id}/sources`, {
        ...api,
        sources: { ...api.sources, list, refresh, stopRefresh: stop }
    });
    await screen.findByRole('heading', { name: 'No Sources yet' });

    return { list, stop, user: userEvent.setup() };
};

describe('the recount of a Project', () => {
    it('shows how far it is, and then reads the page again', async () => {
        const rest = Promise.withResolvers<undefined>();
        const { list } = await openOutdated(async () =>
            (async function* () {
                yield { done: 0, total: 2 };
                yield { id: outdatedId, done: 1, total: 2 };
                await rest.promise;
                yield { id: outdatedId, done: 2, total: 2 };
            })()
        );

        expect(await screen.findByText('Recounting 2 Sources')).toBeInTheDocument();
        await expect
            .poll(() =>
                screen
                    .queryByRole('progressbar', { name: 'Recounting' })
                    ?.getAttribute('aria-valuenow')
            )
            .toBe('50');
        const reads = list.mock.calls.length;
        rest.resolve(undefined);

        expect(await screen.findByText('Recount done')).toBeInTheDocument();
        await expect.poll(() => list.mock.calls.length).toBeGreaterThan(reads);
    });

    it('reads the page again after a cancel, once main has ended the current Source', async () => {
        const last = Promise.withResolvers<undefined>();
        const { list, stop, user } = await openOutdated(async () =>
            (async function* () {
                yield { done: 0, total: 2 };
                await last.promise;
                yield { id: outdatedId, done: 1, total: 2 };
            })()
        );

        await user.click(await screen.findByRole('button', { name: 'Cancel' }));

        await expect.poll(() => screen.queryByText('Recounting 2 Sources')).toBeNull();
        expect(stop).toHaveBeenCalled();
        const reads = list.mock.calls.length;
        last.resolve(undefined);
        await expect.poll(() => list.mock.calls.length).toBeGreaterThan(reads);
        expect(screen.queryByText('Recount done')).toBeNull();
    });

    it('says when it cannot start', async () => {
        await openOutdated(() => Promise.reject(new ORPCError('storage.busy')));

        expect(await screen.findByText(/storage\.busy/)).toBeInTheDocument();
    });

    it('says how many Sources failed', async () => {
        await openOutdated(async () =>
            steps(
                { done: 0, total: 1 },
                { id: outdatedId, done: 1, total: 1, code: 'storage.busy' }
            )
        );

        expect(await screen.findByText(/could not read 1 Source again/)).toBeInTheDocument();
    });
});
