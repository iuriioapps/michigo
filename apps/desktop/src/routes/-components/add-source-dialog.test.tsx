import type { ImportStep, PlanImportStep } from '@michigo/core/schemas';
import { ORPCError } from '@orpc/client';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { importPlan } from '../../fake/add-source';
import { type ApiStub, createApiStub, renderRoute, steps } from '../../test/render';

type Imports = ApiStub['imports'];

// Files a person picks in the system dialog.
const picked = [new File(['雪'], '1.srt'), new File(['月'], '2.srt')];

/** A stored Project whose Import takes the two files, with the calls that main gets. */
async function pick(change: Partial<Imports> = {}, files = picked) {
    const api = createApiStub();
    const imports = {
        plan: vi.fn<Imports['plan']>(change.plan ?? api.imports.plan),
        run: vi.fn<Imports['run']>(change.run ?? api.imports.run),
        cancel: vi.fn<Imports['cancel']>(change.cancel ?? api.imports.cancel)
    };
    const { id: projectId } = await api.projects.create({ name: 'Lantern Street' }, {});
    await api.groups.create({ projectId, name: 'Season 1' }, {});
    renderRoute(`/projects/${projectId}/sources`, { ...api, imports });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Import' }));
    await user.upload(await screen.findByLabelText('Choose files'), files);

    return { ...imports, projectId, user, dialog: await screen.findByRole('dialog') };
}

const planned = (plan: Partial<typeof importPlan>, imported: string[] = []) => ({
    plan: () =>
        Promise.resolve(
            steps<PlanImportStep>({
                kind: 'plan',
                plan: { files: [], skipped: [], ...plan },
                imported
            })
        )
});
const [first, second] = importPlan.files;
const two = [first!, second!];

describe('the import of several files', () => {
    it('shows the groups, the warnings and the skipped files, and imports what is ticked', async () => {
        const { dialog, user, plan, run, projectId } = await pick();
        const box = (name: string) => within(dialog).getByRole('checkbox', { name });

        expect(await within(dialog).findByText('59 of 61 selected.')).toBeInTheDocument();
        expect(plan.mock.calls[0]?.[0]).toEqual({
            projectId,
            paths: ['/Texts/1.srt', '/Texts/2.srt']
        });
        expect(box('hoshi_s01e01')).not.toBeChecked();
        expect(within(dialog).getByText('Already imported')).toBeInTheDocument();
        expect(box('Select Season 1')).toBePartiallyChecked();
        expect(within(dialog).getByText('existing group, reused')).toBeInTheDocument();
        expect(within(dialog).getByText('new group, from the folder name')).toBeInTheDocument();
        expect(within(dialog).getByText('extras')).toBeInTheDocument();

        expect(within(dialog).getByText('Same file twice')).toBeInTheDocument();
        expect(box('hoshi_s01e01')).toHaveAccessibleDescription('Already imported');
        expect(within(dialog).getByRole('status')).toHaveTextContent('61 files found');

        await user.click(
            within(dialog).getByRole('button', {
                name: 'Show the 6 skipped files and their reasons'
            })
        );
        expect(within(dialog).getByText(/Michigo does not follow links/)).toBeInTheDocument();

        // A partly ticked group ticks every file first. A second click leaves them out.
        await user.click(box('Select Season 3'));
        await user.click(box('Select Season 3'));
        await user.click(box('hoshi_s01e01'));
        await user.click(within(dialog).getByRole('button', { name: 'Import 4 files' }));

        expect(
            await screen.findByRole('heading', { name: '4 imported, 6 skipped, 0 failed' })
        ).toBeInTheDocument();
        expect(run.mock.calls[0]?.[0]).toMatchObject({
            projectId,
            paths: ['/Texts/1.srt', '/Texts/2.srt'],
            files: [
                'Season 1/hoshi_s01e01.srt',
                'Season 1/hoshi_s01e05.srt',
                'Season 1/hoshi_s01e06.ass',
                'ed_hoshizora.lrc'
            ].map(id => ({ id, hash: id }))
        });
        await user.click(screen.getByRole('button', { name: 'Open the Sources' }));
        expect(await screen.findByRole('link', { name: 'ed_hoshizora' })).toBeInTheDocument();
    });

    it('lists a large batch in steps, and keeps the focus in the list', async () => {
        const files = Array.from({ length: 250 }, (_, i) => ({
            ...first!,
            id: String(i),
            hash: String(i),
            title: `t${i}`,
            group: `g${i % 2}`
        }));
        const sent: number[] = [];
        const { dialog, user } = await pick({
            ...planned({ files }),
            // One step, because 250 at once keep the page busy for seconds on a loaded machine.
            run: async input => {
                sent.push(input.files.length);

                return (async function* () {
                    yield await Promise.resolve({ id: '0' });
                })();
            }
        });

        await user.click(
            await within(dialog).findByRole('button', { name: 'Show 151 more files' })
        );

        // The first group is whole now. The second one follows it.
        expect(within(dialog).getByRole('checkbox', { name: 't198' })).toHaveFocus();
        expect(within(dialog).getByRole('checkbox', { name: 'Select g1' })).toBeInTheDocument();
        await user.click(within(dialog).getByRole('button', { name: 'Show 52 more files' }));
        expect(within(dialog).queryByRole('button', { name: /more file/ })).toBeNull();
        expect(within(dialog).getAllByRole('checkbox')).toHaveLength(252);
        await user.click(within(dialog).getByRole('button', { name: 'Import 250 files' }));
        await expect.poll(() => sent).toEqual([250]);
    });

    it('says why a cancel failed, and what a canceled run left', async () => {
        const rest = Promise.withResolvers<undefined>();
        const { dialog, user } = await pick({
            cancel: () => Promise.reject(new ORPCError('storage.busy')),
            run: async ({ files }) =>
                (async function* () {
                    yield { id: files[0]?.id ?? '' };
                    await rest.promise;
                })()
        });
        await user.click(await within(dialog).findByRole('button', { name: 'Import 59 files' }));
        await user.click(await within(dialog).findByRole('button', { name: 'Cancel' }));
        expect(await within(dialog).findByRole('alert')).toHaveTextContent('storage.busy');
        expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeEnabled();
        rest.resolve(undefined);

        expect(await within(dialog).findByText(/^58 files were not imported/)).toBeInTheDocument();
        expect(within(dialog).getByRole('status')).toHaveTextContent('1 imported');
    });

    it('shows how far main is, and stops when the learner closes the dialog', async () => {
        const held = Promise.withResolvers<undefined>();
        let signal: AbortSignal | undefined;
        const { user } = await pick({
            plan: async (_, options) => {
                signal = options.signal;

                return (async function* () {
                    yield { kind: 'progress' as const, done: 12, total: 48 };
                    await held.promise;
                })();
            }
        });

        await waitFor(() => {
            expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '12');
        });
        await user.keyboard('{Escape}');

        await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
        expect(signal?.aborted).toBe(true);
        held.resolve(undefined);
    });

    it('stops a run after its file, and keeps what is imported', async () => {
        const stopped = Promise.withResolvers<undefined>();
        const { dialog, user, cancel } = await pick({
            run: async ({ files }) =>
                (async function* () {
                    yield { id: files[0]?.id ?? '' };
                    await stopped.promise;
                    yield { id: files[1]?.id ?? '' };
                })()
        });
        await user.click(await within(dialog).findByRole('button', { name: 'Import 59 files' }));
        await screen.findByRole('heading', { name: 'Importing 2 of 59' });
        expect(within(dialog).getByText('hoshi_s01e06')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Cancel' }));
        const canceling = await screen.findByRole('button', { name: 'Stopping after this file' });
        expect(canceling).toHaveAttribute('aria-disabled', 'true');
        // Neither the repeat nor Escape does more.
        fireEvent.click(canceling);
        await user.keyboard('{Escape}');
        expect(cancel).toHaveBeenCalledOnce();
        stopped.resolve(undefined);

        expect(
            await screen.findByRole('heading', { name: '2 imported, 6 skipped, 0 failed' })
        ).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Open the Sources' }));
        await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Import' }));
        expect(await screen.findByRole('button', { name: 'Choose files' })).toBeInTheDocument();
    });

    it('names each file that failed, and why', async () => {
        const { dialog, user } = await pick({
            ...planned({ files: importPlan.files.slice(0, 3) }),
            run: async ({ files }) =>
                steps<ImportStep>(
                    ...['source.changed', 'source.unreadable', 'storage.failed'].map(
                        (code, index) => ({ id: files[index]?.id ?? '', code })
                    )
                )
        });
        await user.click(await within(dialog).findByRole('button', { name: 'Import 3 files' }));

        await screen.findByRole('heading', { name: '0 imported, 0 skipped, 3 failed' });
        const failures = within(dialog)
            .getAllByRole('listitem')
            .map(({ textContent }) => textContent);
        expect(failures).toEqual(
            expect.arrayContaining([
                expect.stringMatching(/^Season 1\/hoshi_s01e01\.srt: it changed/),
                expect.stringMatching(/^Season 1\/hoshi_s01e05\.srt: Michigo could not read/),
                expect.stringMatching(/^Season 1\/hoshi_s01e06\.ass: .*storage\.failed/)
            ])
        );
    });

    it('says why a run stopped, with what it imported before', async () => {
        const { dialog, user } = await pick({
            ...planned({ files: two }),
            run: async ({ files }) =>
                (async function* () {
                    yield { id: files[0]?.id ?? '' };
                    throw new ORPCError('batch.stopped');
                })()
        });
        await user.click(await within(dialog).findByRole('button', { name: 'Import 2 files' }));

        await screen.findByRole('heading', { name: '1 imported, 0 skipped, 0 failed' });
        expect(within(dialog).getByRole('alert')).toHaveTextContent('batch.stopped');
    });

    it('imports the one file of a zip at once', async () => {
        const { run, user } = await pick(planned({ files: [first!] }), [new File(['x'], 'a.zip')]);

        expect(await screen.findByText('Added the Source')).toBeInTheDocument();
        await expect
            .poll(() => screen.queryByRole('heading', { name: /^(Add Sources|Importing)/ }))
            .toBeNull();
        expect(run).toHaveBeenCalledOnce();
        // The next one starts over.
        await user.click(screen.getByRole('button', { name: 'Import' }));
        expect(await screen.findByLabelText('Choose files')).toBeInTheDocument();
    });

    it.each([
        [{ skipped: importPlan.skipped }, /cannot import any of these files/],
        [{}, /has no files/],
        [{ refused: { kind: 'tooMany' as const } }, /takes up to 2,000 files/],
        [{ refused: { kind: 'tooLarge' as const } }, /larger than 1 GB/],
        [{ refused: { kind: 'unsafe' as const, file: 'a.zip' } }, /not a safe zip/]
    ])('has nothing to import from the plan %j', async (plan, message) => {
        const { dialog } = await pick(planned(plan));

        expect(
            await within(dialog).findByText(
                (_, element) => message.test(element?.textContent ?? ''),
                {
                    selector: 'h3, [role=alert] *'
                }
            )
        ).toBeInTheDocument();
        expect(within(dialog).queryByRole('button', { name: /^Import [1-9]/ })).toBeNull();
    });

    it('says why main could not plan', async () => {
        await pick({ plan: () => Promise.reject(new ORPCError('batch.failed')) });

        expect(await screen.findByRole('alert')).toHaveTextContent('batch.failed');
    });
});

/** Presses Choose a folder in a stored Project, with this answer of the system dialog. */
async function chooseFolder(choose: ApiStub['folders']['choose']) {
    const api = createApiStub();
    const plan = vi.fn<Imports['plan']>(api.imports.plan);
    const { id: projectId } = await api.projects.create({ name: 'Lantern Street' }, {});
    renderRoute(`/projects/${projectId}/sources`, {
        ...api,
        folders: { ...api.folders, choose },
        imports: { ...api.imports, plan }
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Import' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Choose a folder' }));

    return { plan, projectId };
}

describe('Choose a folder', () => {
    it('previews the folder of the system dialog', async () => {
        const { plan, projectId } = await chooseFolder(() =>
            Promise.resolve({ path: '/Texts/Season 1' })
        );

        expect(await screen.findByRole('button', { name: 'Import 59 files' })).toBeInTheDocument();
        expect(plan.mock.calls[0]?.[0]).toEqual({ projectId, paths: ['/Texts/Season 1'] });
    });

    it('does nothing when the learner cancels the system dialog', async () => {
        const { plan } = await chooseFolder(() => Promise.resolve({ path: null }));

        await expect
            .poll(() =>
                screen
                    .getByRole('button', { name: 'Choose a folder' })
                    .getAttribute('aria-disabled')
            )
            .toBeNull();
        expect(plan).not.toHaveBeenCalled();
    });

    it('says why the system dialog did not open', async () => {
        await chooseFolder(() => Promise.reject(new ORPCError('folders.open')));

        expect(await screen.findByRole('alert')).toHaveTextContent('folders.open');
    });
});

describe('Add Sources', () => {
    it('names a pasted text after its first line until a title is typed', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources');

        await user.click(await screen.findByRole('button', { name: 'Import' }));
        await user.click(await screen.findByRole('button', { name: 'Paste text' }));
        const text = await screen.findByRole('textbox', { name: 'Text' });

        // The Paste text button is gone, so focus moves to the field that replaced it.
        await expect.poll(() => document.activeElement).toBe(text);
        await user.keyboard('雪の村{Enter}二行目');

        const title = screen.getByRole('textbox', { name: 'Title (required)' });

        expect(title).toHaveValue('雪の村');

        // An emptied title stays empty, and the Source cannot be added without one.
        await user.clear(title);
        expect(screen.getByRole('button', { name: 'Add Source' })).toBeDisabled();
        await user.type(title, '雪');

        await user.click(screen.getByRole('button', { name: 'Add Source' }));

        await expect.poll(() => screen.queryByRole('textbox', { name: 'Text' })).toBeNull();
    });

    it('keeps the drop highlight while files move over the parts of the zone', async () => {
        renderRoute('/projects/hoshi/sources');
        await userEvent.click(await screen.findByRole('button', { name: 'Import' }));

        const heading = await screen.findByText('Drop files, folders or zip archives here');
        const zone = heading.parentElement!;

        act(() => {
            fireEvent.dragOver(zone);
        });
        expect(zone).toHaveAttribute('data-over');

        // Onto the heading inside the zone: still over it.
        act(() => {
            fireEvent.dragLeave(zone, { relatedTarget: heading });
        });
        expect(zone).toHaveAttribute('data-over');

        // Out of the zone: the highlight ends.
        act(() => {
            fireEvent.dragLeave(zone, { relatedTarget: document.body });
        });
        expect(zone).not.toHaveAttribute('data-over');
    });
});
