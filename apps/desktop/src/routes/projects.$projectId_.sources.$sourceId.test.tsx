import type { RefreshStep, SourceLine } from '@michigo/core/schemas';
import { ORPCError } from '@orpc/client';
import { screen, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { readingDefaults, setReadingOptions } from '../lib/reading-options';
import { type ApiStub, createApiStub, renderRoute, steps } from '../test/render';

describe('source route', () => {
    // The options are shared for the window, so each test starts from the defaults.
    afterEach(() => {
        setReadingOptions(readingDefaults);
    });

    it('lists the unknown words beside the text in an ultrawide window', async () => {
        const user = userEvent.setup();
        const configured = { width: window.innerWidth, height: window.innerHeight };

        await page.viewport(3440, 1440);
        try {
            renderRoute('/projects/hoshi/sources/notes-1');

            const column = await screen.findByRole('complementary', { name: 'Unknown words' });
            const first = within(column).getByRole('button', { name: '魔法' });

            // Most frequent first; a word opens its detail, docked beside the column.
            expect(within(column).getAllByRole('button')[0]).toBe(first);
            await user.click(first);
            expect(await screen.findByRole('dialog', { name: 'Word detail' })).toBeVisible();
            expect(first).toHaveAttribute('aria-current', 'true');
        } finally {
            await page.viewport(configured.width, configured.height);
        }
    });

    it('keeps the unknown words out of a default window', async () => {
        renderRoute('/projects/hoshi/sources/notes-1');

        await screen.findByRole('navigation', { name: 'Source' });
        expect(
            screen.queryByRole('complementary', { name: 'Unknown words' })
        ).not.toBeInTheDocument();
    });

    it('opens in the Reader with the Source tabs', async () => {
        renderRoute('/projects/hoshi/sources/notes-1');

        const tabs = await screen.findByRole('navigation', { name: 'Source' });

        await expect
            .poll(() => within(tabs).getByRole('link', { name: 'Reader' }))
            .toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('button', { name: '魔法使い' })).toHaveAttribute(
            'aria-description',
            expect.stringContaining('Unknown')
        );
    });

    it('opens a word in the Word detail, whose Known switch changes the mark in the text', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/notes-1');

        const word = await screen.findByRole('button', { name: '魔法使い' });
        await user.click(word);

        const panel = await screen.findByRole('dialog', { name: 'Word detail' });
        const known = within(panel).getByRole('switch', { name: 'Known' });

        expect(known).not.toBeChecked();

        await user.click(known);

        await expect
            .poll(() => word.getAttribute('aria-description') ?? '')
            .not.toContain('Unknown');
    });

    it('opens the Grammar Pattern popover from a marked pattern', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/s1e02');

        await user.click(await screen.findByRole('button', { name: 'てしまって' }));

        const popover = await screen.findByRole('dialog', { name: 'Grammar Pattern' });

        expect(within(popover).getByText('〜てしまう')).toHaveAttribute('lang', 'ja');
        expect(
            within(popover).getByRole('link', { name: 'Show in the Grammar tab' })
        ).toHaveAttribute('href', '/projects/hoshi/grammar');
    });

    it('numbers the Lines of subtitles', async () => {
        renderRoute('/projects/hoshi/sources/s1e01');

        await screen.findByRole('button', { name: '魔法使い' });

        // The fixture has seven Lines; nothing else on the page reads 7.
        expect(screen.getByText('7')).toBeInTheDocument();
    });

    it('returns to the Sources tab after Delete Source in the Source menu', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/notes-1');

        await user.click(await screen.findByRole('button', { name: 'Source menu' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Delete Source' }));
        await user.click(await screen.findByRole('button', { name: 'Delete Source' }));

        expect(await screen.findByRole('heading', { name: 'Sources', level: 2 })).toBeVisible();
    });

    it('shows the words of the Source with the Scope fixed to it', async () => {
        renderRoute('/projects/hoshi/sources/notes-1/words');

        expect(await screen.findByText('This Source')).toBeInTheDocument();
        expect(screen.getByRole('table', { name: 'Words' })).toBeInTheDocument();
    });

    it('returns focus to the word open now when the Word detail closes', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/notes-1');

        await user.click(await screen.findByRole('button', { name: '魔法使い' }));
        // A word left of the panel, which floats over the right of the text.
        const journey = screen.getAllByRole('button', { name: '旅' })[0];

        if (journey === undefined) {
            throw new Error('No 旅 in the text');
        }
        await user.click(journey);
        const panel = await screen.findByRole('dialog', { name: 'Word detail' });
        await user.click(within(panel).getByRole('button', { name: 'Play' }));
        await user.keyboard('{Escape}');

        await expect.poll(() => document.activeElement).toBe(journey);
    });

    it('gives the text the scheme of a dark color set and toggles marks with U', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/notes-1');

        const word = await screen.findByRole('button', { name: '魔法使い' });
        await user.click(screen.getByRole('button', { name: 'Reading options' }));
        await user.click(await screen.findByRole('radio', { name: 'Dark' }));
        await user.keyboard('{Escape}');

        // The text box itself, not the app, takes the set's scheme.
        expect(getComputedStyle(word).colorScheme).toBe('dark');
        expect(getComputedStyle(document.body).colorScheme).toBe('light dark');

        await user.keyboard('u');

        // The popover closed with Escape; it shows the new value when it opens again.
        await user.click(screen.getByRole('button', { name: 'Reading options' }));

        expect(
            await screen.findByRole('switch', { name: /Highlight unknown words/ })
        ).not.toBeChecked();
    });

    it('toggles line numbers with N and JLPT colors with J', async () => {
        const user = userEvent.setup();
        // Prose shows no line numbers until N; subtitles always number their Lines.
        renderRoute('/projects/hoshi/sources/notes-1');

        await screen.findByRole('button', { name: '魔法使い' });
        await user.keyboard('n');
        await user.keyboard('j');
        await user.click(screen.getByRole('button', { name: 'Reading options' }));

        expect(await screen.findByRole('switch', { name: /Line numbers/ })).toBeChecked();
        // Both start off, so each key turned its option on.
        expect(screen.getByRole('switch', { name: /Color by JLPT level/ })).toBeChecked();
    });

    it('grows the text with Mod and = and shrinks it with Mod and -', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/notes-1');

        const word = await screen.findByRole('button', { name: '魔法使い' });
        const size = () => Number.parseFloat(getComputedStyle(word).fontSize);
        const start = size();

        await user.keyboard('{Control>}={/Control}');
        await expect.poll(size).toBeGreaterThan(start);

        await user.keyboard('{Control>}-{/Control}{Control>}-{/Control}');
        await expect.poll(size).toBeLessThan(start);
    });

    it('renames the Source and moves it to a group from the Source menu', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources/notes-1');

        await user.click(await screen.findByRole('button', { name: 'Source menu' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Rename' }));
        const title = await screen.findByRole('textbox', { name: /Name/ });
        await user.clear(title);
        await user.type(title, '旅のメモ 改');
        await user.click(screen.getByRole('button', { name: 'Save' }));
        expect(await screen.findByText('Renamed the Source')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Source menu' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Move to group' }));
        const groups = await screen.findByRole('menu', { name: 'Move to group' });
        await user.click(
            within(groups)
                .getAllByRole('menuitem')
                .find(item => item.getAttribute('aria-disabled') !== 'true')!
        );
        expect(await screen.findByText('Moved the Source')).toBeInTheDocument();
    });
});

/** Matches what K announces, whose word stands in an element of its own. */
const said = (text: string) => (_: string, element: Element | null) =>
    element?.tagName === 'OUTPUT' && element.textContent === text;

/** Opens a stored Source, whose text the stub gives: 魔法使いの旅。 and 旅の途中。 */
const openStored = async (api: ApiStub, tab = 'reader') => {
    const project = await api.projects.create({ name: 'Lantern Street' }, {});
    const source = await api.sources.create(
        { projectId: project.id, title: '旅の本', text: '旅' },
        {}
    );

    return renderRoute(`/projects/${project.id}/sources/${source.id}/${tab}`, api);
};
/** The Sources of the Project that `openStored` made. */
const storedIn = async (api: ApiStub) => {
    const made = (await api.projects.list(undefined, {})).find(
        ({ name }) => name === 'Lantern Street'
    );

    return api.sources.list({ projectId: made!.id }, {});
};
const words = async (name: string) => screen.findAllByRole('button', { name });

const compoundForm = () => screen.queryByRole('dialog', { name: 'Make a Compound' });

describe('a stored Source', () => {
    it('asks for its text, Known words and Coverage after main has read it again', async () => {
        const api = createApiStub();
        const asked: string[] = [];
        const note =
            <Input, Output>(
                name: string,
                call: (input: Input, options: { signal?: AbortSignal }) => Output
            ) =>
            (input: Input, options: { signal?: AbortSignal }) => {
                asked.push(name);

                return call(input, options);
            };
        let again = true;
        const { router } = await openStored({
            ...api,
            sources: {
                ...api.sources,
                read: note('read', api.sources.read),
                refresh: input => {
                    const id = 'id' in input ? input.id : undefined;
                    asked.push('refresh');

                    return Promise.resolve(
                        again
                            ? steps({ done: 0, total: 1 }, { id, done: 1, total: 1 })
                            : steps<RefreshStep>()
                    );
                }
            },
            words: { ...api.words, knownIn: note('knownIn', api.words.knownIn) },
            coverage: { ...api.coverage, ofSource: note('ofSource', api.coverage.ofSource) }
        });
        await words('旅');
        const address = router.state.location.pathname;

        expect(asked[0]).toBe('refresh');
        expect(asked).toEqual(expect.arrayContaining(['read', 'knownIn', 'ofSource']));

        // The page keeps its text, until main has read the Source again.
        for (const outdated of [false, true]) {
            again = outdated;
            await router.navigate({ to: '/' });
            asked.length = 0;
            await router.navigate({ to: address });
            await words('旅');
            expect(asked.includes('read')).toBe(outdated);
        }
    });

    it('shows subtitles as numbered Lines that keep their line breaks', async () => {
        const api = createApiStub();
        const { id } = await api.projects.create({ name: 'Lantern Street' }, {});
        const { id: sourceId } = await api.sources.addFile(
            { projectId: id, path: '/Texts/朝の市場.srt' },
            {}
        );
        const read: ApiStub['sources']['read'] = async (input, options) => ({
            ...(await api.sources.read(input, options)),
            lines: JSON.stringify([
                [
                    ['朝だ。\n', []],
                    ['行こう。', []]
                ],
                [['はい。', []]]
            ])
        });
        renderRoute(`/projects/${id}/sources/${sourceId}/reader`, {
            ...api,
            sources: { ...api.sources, read }
        });

        const first = await screen.findByText(/朝だ。/);

        // Chromium lays the block out a moment later, and only then its text has the break.
        await expect.poll(() => first.innerText).toBe('朝だ。\n行こう。');
        expect(screen.getByText('2')).toBeVisible();
        expect(screen.getByText('Subtitles (SRT)')).toBeVisible();
    });

    it('marks a word Known in the Word detail, wherever the word stands', async () => {
        const user = userEvent.setup();
        await openStored(createApiStub());

        expect(await screen.findByRole('heading', { name: '旅の本', level: 1 })).toBeVisible();
        await expect
            .poll(async () => (await words('旅')).map(word => word.ariaDescription))
            .toEqual(['Unknown', 'Unknown']);
        expect((await words('の'))[0]?.ariaDescription).toBe('Unrecognized');

        await user.click((await words('旅'))[0]!);
        const detail = await screen.findByRole('dialog', { name: 'Word detail' });
        expect(await within(detail).findByText('たび')).toBeInTheDocument();
        await user.click(within(detail).getByRole('switch', { name: 'Known' }));

        await expect
            .poll(async () => (await words('旅')).map(word => word.ariaDescription))
            .toEqual([null, null]);
        expect((await words('魔法使い'))[0]?.ariaDescription).toBe('Unknown');
        // Nothing stores the other actions yet.
        expect(within(detail).queryByRole('button', { name: 'More' })).toBeNull();
    });

    it('follows a word that is marked Known in the rings of the Source', async () => {
        const user = userEvent.setup();
        await openStored(createApiStub());
        const rings = await screen.findByRole('button', { name: /^0\.0% Coverage/ });
        await expect.poll(async () => (await words('旅'))[0]?.ariaDescription).toBe('Unknown');

        (await words('旅'))[0]?.focus();
        await user.keyboard('k');

        await expect.poll(() => rings.getAttribute('aria-label')).toMatch(/^50\.0% Coverage/);
        await user.click(rings);
        const details = await screen.findByRole('dialog', { name: 'Coverage of this Source' });
        expect(
            within(details).getByText('1 of 3 words, 2 unknown (1 Unrecognized)')
        ).toBeInTheDocument();

        await user.click(within(details).getByRole('button', { name: 'Change the target' }));
        expect(await screen.findByRole('textbox', { name: 'Coverage target' })).toBeVisible();
    });

    it('names the error when the Coverage of the Source cannot be read', async () => {
        const api = createApiStub();
        await openStored({
            ...api,
            coverage: {
                ...api.coverage,
                ofSource: () => Promise.reject(new ORPCError('storage.failed'))
            }
        });

        expect(await screen.findByRole('alert')).toHaveTextContent('storage.failed');
        expect(await words('旅')).toHaveLength(2);
    });

    it('toggles Known on the focused word with K, and says so', async () => {
        const user = userEvent.setup();
        await openStored(createApiStub());
        const [word] = await words('魔法使い');
        await expect.poll(() => word?.ariaDescription).toBe('Unknown');

        word?.focus();
        await user.keyboard('k');
        expect(await screen.findByText(said('魔法使い: Known'))).toBeInTheDocument();
        await expect.poll(async () => (await words('魔法使い'))[0]?.ariaDescription).toBeNull();

        await user.keyboard('k');
        expect(await screen.findByText(said('魔法使い: not Known'))).toBeInTheDocument();
        await expect
            .poll(async () => (await words('魔法使い'))[0]?.ariaDescription)
            .toBe('Unknown');
    });

    it('shows the marks again when the Source opens a second time', async () => {
        const user = userEvent.setup();
        await openStored(createApiStub());
        await expect.poll(async () => (await words('旅'))[0]?.ariaDescription).toBe('Unknown');

        await user.click(
            within(screen.getByRole('main')).getByRole('link', { name: 'Lantern Street' })
        );
        await user.click(await screen.findByRole('link', { name: '旅の本' }));

        await expect.poll(async () => (await words('旅'))[0]?.ariaDescription).toBe('Unknown');
    });

    it('brings the mark back when main does not save it', async () => {
        const user = userEvent.setup();
        const api = createApiStub();
        const { promise, reject } = Promise.withResolvers<never>();
        await openStored({ ...api, words: { ...api.words, setKnown: () => promise } });
        await expect.poll(async () => (await words('旅'))[0]?.ariaDescription).toBe('Unknown');

        (await words('旅'))[0]?.focus();
        await user.keyboard('k');
        await expect.poll(async () => (await words('旅'))[0]?.ariaDescription).toBeNull();
        reject(new ORPCError('storage.failed'));

        expect(await screen.findByText(/storage\.failed/)).toBeInTheDocument();
        await expect.poll(async () => (await words('旅'))[0]?.ariaDescription).toBe('Unknown');
        expect(screen.queryByText(said('旅: Known'))).toBeNull();
    });

    it('shows a word that another Source marked Known, from the first draw', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        // Slow, so that a page which shows before its marks are read again is seen.
        const api = {
            ...stub,
            words: {
                ...stub.words,
                knownIn: async (...input: Parameters<typeof stub.words.knownIn>) => {
                    await new Promise(resolve => {
                        setTimeout(resolve, 60);
                    });

                    return stub.words.knownIn(...input);
                }
            }
        };
        const { router } = await openStored(api);
        const [project] = (await api.projects.list(undefined, {})).filter(
            ({ name }) => name === 'Lantern Street'
        );
        const other = await api.sources.create(
            { projectId: project!.id, title: '夜の本', text: '旅' },
            {}
        );
        const first = router.state.location.pathname;
        await expect.poll(async () => (await words('旅'))[0]?.ariaDescription).toBe('Unknown');

        await router.navigate({ to: first.replace(/[^/]+\/reader$/, `${other.id}/reader`) });
        await screen.findByRole('heading', { name: '夜の本', level: 1 });
        (await words('旅'))[0]?.focus();
        await user.keyboard('k');
        await screen.findByText(said('旅: Known'));
        // The page says it before main has saved it.
        await expect.poll(() => router.options.context.queryClient.isMutating()).toBe(0);
        await router.navigate({ to: first });
        await screen.findByRole('heading', { name: '旅の本', level: 1 });

        expect((await words('旅'))[0]?.ariaDescription).toBeNull();
    });

    it('keeps the last choice when an earlier one is slow to save', async () => {
        const user = userEvent.setup();
        const api = createApiStub();
        const { promise, resolve } = Promise.withResolvers<undefined>();
        const setKnown = vi.fn<ApiStub['words']['setKnown']>(async (...call) => {
            if (setKnown.mock.calls.length === 1) {
                await promise;
            }

            return api.words.setKnown(...call);
        });
        await openStored({ ...api, words: { ...api.words, setKnown } });
        await expect.poll(async () => (await words('旅'))[0]?.ariaDescription).toBe('Unknown');

        (await words('旅'))[0]?.focus();
        await user.keyboard('k');
        await screen.findByText(said('旅: Known'));
        await user.keyboard('k');
        await screen.findByText(said('旅: not Known'));
        resolve(undefined);

        await expect.poll(() => setKnown.mock.calls.length).toBe(2);
        await expect.poll(async () => (await api.words.get({ id: 2 }, {})).known).toBe(false);
        expect((await words('旅'))[0]?.ariaDescription).toBe('Unknown');
    });

    it('has no Known state for an Unrecognized piece', async () => {
        const user = userEvent.setup();
        const api = createApiStub();
        const setKnown = vi.fn<ApiStub['words']['setKnown']>(api.words.setKnown);
        await openStored({ ...api, words: { ...api.words, setKnown } });
        await expect.poll(async () => (await words('旅'))[0]?.ariaDescription).toBe('Unknown');

        await user.click((await words('の'))[0]!);
        const detail = await screen.findByRole('dialog', { name: 'Word detail' });
        expect(within(detail).getByText(/It counts as unknown until you act\.$/)).toBeVisible();
        expect(within(detail).queryByRole('switch')).toBeNull();
        expect(within(detail).queryByRole('button', { name: /^Add/ })).toBeNull();

        await user.keyboard('{Escape}');
        (await words('の'))[0]?.focus();
        await user.keyboard('k');
        await screen.findByText(said('の: Unrecognized, so it cannot be Known'));
        expect(setKnown).not.toHaveBeenCalled();
    });

    it('promotes an Unrecognized piece, and reads the text again with it', async () => {
        const api = createApiStub();
        const promote = vi.spyOn(api.words, 'make');
        await openStored(api);
        await userEvent.click((await words('の'))[0]!);
        await userEvent.click(await screen.findByRole('button', { name: 'Promote to word' }));

        const dialog = await screen.findByRole('dialog', { name: 'Promote の to a word?' });
        const field = within(dialog).getByRole('textbox', { name: 'Reading (optional)' });
        await userEvent.fill(field, 'ノ');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Promote to word' }));

        expect(await screen.findByText('Promoted word')).toBeInTheDocument();
        expect(promote.mock.lastCall?.[0]).toEqual({
            kind: 'promoted',
            text: 'の',
            reading: 'ノ'
        });
        const detail = screen.getByRole('dialog', { name: 'Word detail' });
        await vi.waitFor(() => {
            expect(within(detail).getByRole('switch', { name: 'Known' })).toHaveFocus();
        });
        await expect.poll(async () => (await words('の'))[0]?.ariaDescription).toBe('Unknown');

        // A slip in the reading can be corrected.
        const reading = within(detail).getByRole('textbox', { name: 'Reading' });
        expect(reading).toHaveValue('ノ');
        await userEvent.fill(reading, 'の');
        await userEvent.keyboard('{Enter}');
        await expect
            .poll(async () => (await api.words.get({ id: 3 }, {})).spellings[0]?.reading)
            .toBe('の');
    });

    it('makes one word of a selection inside a phrase', async () => {
        const api = createApiStub();
        const make = vi.fn<ApiStub['words']['make']>(api.words.make);
        make.mockRejectedValueOnce(new ORPCError('storage.failed'));
        const { router } = await openStored({ ...api, words: { ...api.words, make } });
        await expect.poll(async () => (await words('旅'))[0]?.ariaDescription).toBe('Unknown');
        const read = vi.spyOn(router, 'invalidate');

        (await words('魔法使い'))[0]?.focus();
        await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
        await screen.findByText(said('魔法使いの selected. Press Enter to make a Compound.'));
        // The focus stays, so the selection can grow.
        await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
        const form = await screen.findByRole('dialog', { name: 'Make a Compound' });
        await expect.poll(() => within(form).queryByText('魔法使いの旅')).not.toBeNull();
        const reading = within(form).getByRole('textbox', { name: 'Reading' });
        await expect.poll(() => reading).toHaveValue('まほうつかいのたび');

        await userEvent.keyboard('{Enter}');
        expect(reading).toHaveFocus();
        await userEvent.fill(reading, 'まほうのたび');
        await userEvent.keyboard('{Enter}');
        expect(await within(form).findByText(/storage\.failed/)).toBeInTheDocument();
        await userEvent.keyboard('{Enter}');

        await screen.findByText(said('魔法使いの旅 is one word now'));
        expect(make.mock.lastCall?.[0]).toEqual({
            kind: 'compound',
            text: '魔法使いの旅',
            reading: 'まほうのたび'
        });
        await expect.poll(() => read.mock.calls.length).toBe(1);
        await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
    });

    it('takes a selection of the mouse, also from a word of one character', async () => {
        await openStored(createApiStub());
        const [no] = await words('の');
        const [journey] = await words('旅');

        await userEvent.dragAndDrop(no!, journey!);
        const form = await screen.findByRole('dialog', { name: 'Make a Compound' });
        expect(within(form).getByText('の旅')).toBeInTheDocument();
        expect((await words('旅'))[0]).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        expect(within(form).getByRole('textbox')).toHaveFocus();

        // A click still opens the word, and gives it the focus back.
        await userEvent.keyboard('{Escape}');
        await userEvent.click((await words('の'))[0]!);
        await screen.findByRole('dialog', { name: 'Word detail' });
        await userEvent.keyboard('{Escape}');
        await expect.poll(async () => document.activeElement === (await words('の'))[0]).toBe(true);
    });

    it('makes a Compound once, and keeps the focus on it in the new text', async () => {
        const api = createApiStub();
        const { promise: held, resolve: release } = Promise.withResolvers<undefined>();
        let isMade = false;
        const make = vi.fn<ApiStub['words']['make']>(async (input, options) => {
            await held;
            isMade = true;

            return api.words.make(input, options);
        });
        const together: SourceLine[] = [
            [['魔法使いの旅。', [0, 6, 1, 1]]],
            [['旅の途中。', [0, 1, 2, 2]]]
        ];
        await openStored({
            ...api,
            words: { ...api.words, make },
            sources: {
                ...api.sources,
                read: async (input, options) => {
                    const text = await api.sources.read(input, options);

                    return isMade ? { ...text, lines: JSON.stringify(together) } : text;
                }
            }
        });

        (await words('魔法使い'))[0]?.focus();
        await userEvent.keyboard('{Shift>}{ArrowRight}{ArrowRight}{/Shift}');
        const form = await screen.findByRole('dialog', { name: 'Make a Compound' });
        await userEvent.keyboard('{Enter}');
        await userEvent.fill(within(form).getByRole('textbox'), 'まほう');
        await userEvent.keyboard('{Enter}{Enter}');
        await expect.poll(() => within(form).queryByRole('button', { busy: true })).not.toBeNull();
        await userEvent.keyboard('{Escape}');
        expect(make).toHaveBeenCalledOnce();
        expect(compoundForm()).not.toBeNull();
        release(undefined);

        await expect.poll(compoundForm).toBeNull();
        await expect
            .poll(async () => document.activeElement === (await words('魔法使いの旅'))[0])
            .toBe(true);
    });

    it('deletes a word that the learner made, and reads the text again', async () => {
        const api = createApiStub();
        await api.words.make({ kind: 'promoted', text: 'の', reading: 'の' }, {});
        const { router } = await openStored(api);
        const change = vi.spyOn(api.words, 'change');
        const again = vi.spyOn(router, 'invalidate');
        await userEvent.click((await words('の'))[0]!);

        const remove = await screen.findByRole('button', { name: 'Delete word' });
        await userEvent.click(remove);
        const question = await screen.findByRole('alertdialog', { name: 'Delete の?' });
        expect(within(question).getByText('The text is Unrecognized again.')).toBeInTheDocument();
        await userEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
        expect(change).not.toHaveBeenCalled();

        await userEvent.click(remove);
        await userEvent.click(
            within(await screen.findByRole('alertdialog')).getByRole('button', {
                name: 'Delete word'
            })
        );
        expect(await screen.findByText('Deleted 1 word')).toBeInTheDocument();
        expect(change.mock.lastCall?.[0]).toMatchObject({ kind: 'delete', ids: [3] });
        expect(screen.queryByRole('dialog', { name: 'Word detail' })).toBeNull();
        await expect.poll(() => again.mock.calls.length).toBe(1);
        await expect.poll(async () => (await words('の'))[0]?.ariaDescription).toBe('Unrecognized');
        await expect.poll(async () => document.activeElement === (await words('の'))[0]).toBe(true);
    });

    it('asks before it deletes a Compound, and has no Delete for another word', async () => {
        const api = createApiStub();
        await api.words.make({ kind: 'compound', text: 'の', reading: '' }, {});
        await openStored(api);

        await userEvent.click((await words('の'))[0]!);
        await userEvent.click(await screen.findByRole('button', { name: 'Delete Compound' }));
        const question = await screen.findByRole('alertdialog', {
            name: 'Delete the Compound の?'
        });
        expect(within(question).getByText(/counts as its parts again/)).toBeInTheDocument();
        await userEvent.keyboard('{Escape}{Escape}');
        await expect.poll(() => screen.queryByRole('dialog')).toBeNull();

        await userEvent.click((await words('旅'))[0]!);
        await screen.findByRole('textbox', { name: 'My note' });
        expect(screen.queryByRole('button', { name: /^Delete/ })).toBeNull();
    });

    it('offers no Compound across two Lines, and Escape drops a selection', async () => {
        await openStored(createApiStub());

        (await words('旅'))[0]?.focus();
        await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
        expect((await words('旅')).at(-1)).toHaveFocus();
        expect(compoundForm()).toBeNull();

        await userEvent.keyboard('{ArrowLeft}{Shift>}{ArrowLeft}{/Shift}');
        await expect.poll(compoundForm).not.toBeNull();
        await userEvent.keyboard('{Escape}');
        await expect.poll(compoundForm).toBeNull();
        expect((await words('の'))[0]).toHaveFocus();
    });

    it('keeps what the learner writes about a word', async () => {
        const api = createApiStub();
        const edit = vi.spyOn(api.words, 'edit');
        await openStored(api);
        await userEvent.click((await words('旅'))[0]!);

        const translation = await screen.findByRole('textbox', { name: 'My translation' });
        await userEvent.fill(translation, ' journey ');
        await userEvent.keyboard('{Enter}');
        await userEvent.click(await screen.findByRole('textbox', { name: 'My note' }));
        await userEvent.keyboard('a{Enter}b');
        // Closing the panel saves it too.
        await userEvent.keyboard('{Escape}');

        await expect
            .poll(() => edit.mock.calls.map(([input]) => input))
            .toEqual([
                { id: 2, translation: 'journey' },
                { id: 2, note: 'a\nb' }
            ]);
        await userEvent.click((await words('旅'))[0]!);
        expect(await screen.findByRole('textbox', { name: 'My translation' })).toHaveValue(
            'journey'
        );
    });

    it('leaves a text that was not saved in its field', async () => {
        const api = createApiStub();
        const edit = vi
            .fn<ApiStub['words']['edit']>(api.words.edit)
            .mockRejectedValueOnce(new ORPCError('storage.failed'));
        await openStored({ ...api, words: { ...api.words, edit } });
        await userEvent.click((await words('旅'))[0]!);

        const translation = await screen.findByRole('textbox', { name: 'My translation' });
        await userEvent.fill(translation, 'journey');
        await userEvent.keyboard('{Enter}');
        expect(await screen.findByText(/storage\.failed/)).toBeInTheDocument();
        expect(translation).toHaveValue('journey');

        // Closing the panel tries again, too.
        await userEvent.keyboard('{Escape}');
        await expect
            .poll(async () => (await api.words.get({ id: 2 }, {})).translation)
            .toBe('journey');
    });

    it('keeps what the learner types while a save runs', async () => {
        const api = createApiStub();
        const saves: (() => void)[] = [];
        const edit = vi.fn<ApiStub['words']['edit']>(async (...call) => {
            await new Promise<void>(resolve => {
                saves.push(resolve);
            });

            return api.words.edit(...call);
        });
        const stored = async () => (await api.words.get({ id: 2 }, {})).translation;
        const save = async (count: number) => {
            await expect.poll(() => saves.length).toBe(count);
            saves.at(-1)?.();
        };
        await openStored({ ...api, words: { ...api.words, edit } });
        await userEvent.click((await words('旅'))[0]!);
        const translation = await screen.findByRole('textbox', { name: 'My translation' });

        await userEvent.click(translation);
        await userEvent.keyboard('trip{Enter}{Enter} or journey');
        await save(1);
        await expect.poll(stored).toBe('trip');
        await userEvent.keyboard('{Enter}');
        await save(2);
        await expect.poll(stored).toBe('trip or journey');
        expect(translation).toHaveValue('trip or journey');

        // The old text again is a change too, while the new one is saved.
        await userEvent.fill(translation, 'trip');
        await userEvent.keyboard('{Enter}');
        await expect.poll(() => saves.length).toBe(3);
        await userEvent.fill(translation, 'trip or journey');
        await userEvent.keyboard('{Enter}');
        saves.at(-1)?.();
        await save(4);
        await expect.poll(stored).toBe('trip or journey');
        expect(edit).toHaveBeenCalledTimes(4);
        expect(translation).toHaveValue('trip or journey');
    });

    it('opens a word on its Known switch, also one that was read before', async () => {
        await openStored(createApiStub());

        for (const _ of [1, 2]) {
            await userEvent.click((await words('旅'))[0]!);
            const known = await screen.findByRole('switch', { name: 'Known', description: '旅' });
            await vi.waitFor(() => {
                expect(known).toHaveFocus();
            });
            await userEvent.keyboard('{Escape}');
            await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
        }
    });

    it('corrects the Part of speech, and goes back to the tokenizer value', async () => {
        const api = createApiStub();
        const stored = async () => (await api.words.get({ id: 2 }, {})).partsOfSpeech;
        await openStored(api);
        await userEvent.click((await words('旅'))[0]!);

        const add = await screen.findByRole('button', { name: 'Add a Part of speech' });
        await userEvent.click(add);
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Verb' }));
        await expect.poll(stored).toEqual(['noun', 'verb']);
        await userEvent.click(await screen.findByRole('button', { name: 'Remove Noun' }));
        await expect.poll(stored).toEqual(['verb']);
        expect(add).toHaveFocus();

        await userEvent.click(screen.getByRole('button', { name: 'Reset to tokenizer value' }));
        await expect.poll(stored).toEqual(['noun']);
        expect(add).toHaveFocus();
        expect(await screen.findByRole('button', { name: 'Remove Noun' })).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Reset to tokenizer value' })).toBeNull();
    });

    it('reads the word as the Spelling that stands in the text', async () => {
        const user = userEvent.setup();
        const api = createApiStub();
        const spellings = [
            { id: 9, text: '旅', reading: 'リョ' },
            { id: 2, text: '旅', reading: 'タビ' }
        ];
        const word = await api.words.get({ id: 2 }, {});
        const get = async () => ({ ...word, spellings });
        await openStored({ ...api, words: { ...api.words, get } });

        await user.click((await words('旅'))[0]!);

        const detail = await screen.findByRole('dialog', { name: 'Word detail' });
        expect(await within(detail).findByText('たび')).toBeInTheDocument();
        expect(within(detail).queryByText('りょ')).toBeNull();
    });

    it('keeps the text readable when the Known words cannot be read', async () => {
        const api = createApiStub();
        await openStored({
            ...api,
            words: {
                ...api.words,
                knownIn: () => Promise.reject(new ORPCError('storage.failed'))
            }
        });

        expect(await screen.findByRole('alert')).toHaveTextContent('storage.failed');
        expect((await words('旅'))[0]?.ariaDescription).toBeNull();
    });

    it('offers no Play and no JLPT colors, which have no data', async () => {
        const user = userEvent.setup();
        await openStored(createApiStub());
        const [word] = await words('旅');

        word?.focus();
        await user.keyboard('j');

        expect(word?.getAttribute('aria-keyshortcuts')).toBe('K');
        expect(word?.className).not.toContain('--ul-neutral');
        expect(screen.queryByRole('button', { name: /^Play/ })).toBeNull();
    });

    it('opens on the Reader from the address of a tab it does not have', async () => {
        const { router } = await openStored(createApiStub(), 'grammar');

        await words('旅');
        expect(router.state.location.pathname).toMatch(/\/reader$/);
    });

    it('does not open a Source under the address of another Project', async () => {
        const api = createApiStub();
        const project = await api.projects.create({ name: 'Lantern Street' }, {});
        const other = await api.projects.create({ name: 'Lyrics' }, {});
        const source = await api.sources.create(
            { projectId: project.id, title: '旅の本', text: '旅' },
            {}
        );
        renderRoute(`/projects/${other.id}/sources/${source.id}/reader`, api);

        expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeVisible();
    });

    it.each(['00000000-0000-4000-8000-000000000000', 'x'])(
        'says that %s is no Source',
        async id => {
            const api = createApiStub();
            const project = await api.projects.create({ name: 'Lantern Street' }, {});
            renderRoute(`/projects/${project.id}/sources/${id}/reader`, api);

            expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeVisible();
        }
    );
});

const choose = async (...items: string[]) => {
    await userEvent.click(await screen.findByRole('button', { name: 'Source menu' }));
    for (const name of items) {
        const all = await screen.findAllByRole('menuitem', { name });
        await userEvent.click(all.at(-1)!);
    }
};
const trail = () =>
    within(screen.getByRole('navigation', { name: 'Breadcrumb' }))
        .getAllByRole('listitem')
        .map(item => item.textContent);

describe('the menu of a stored Source', () => {
    it('exports all words of the Source, under its name now', async () => {
        const api = createApiStub();
        const first = Promise.withResolvers<{ count: number } | null>();
        const save = vi
            .spyOn(api.words, 'export')
            .mockReturnValueOnce(first.promise)
            .mockResolvedValueOnce({ count: 1 });
        await openStored(api, 'words');
        await choose('Rename');
        await userEvent.fill(await screen.findByRole('textbox', { name: /Name/ }), '海の本');
        await userEvent.click(screen.getByRole('button', { name: 'Save' }));
        expect(await screen.findByRole('heading', { name: '海の本' })).toBeInTheDocument();

        await choose('Export words as CSV');
        const menu = await screen.findByRole('button', { name: 'Source menu' });
        await expect.poll(() => menu.ariaBusy).toBe('true');
        expect(save.mock.lastCall?.[0]).toMatchObject({
            scope: { kind: 'source' },
            known: 'all',
            name: '海の本'
        });
        first.resolve({ count: 3 });
        expect(await screen.findByText('Exported 3 words as CSV')).toBeInTheDocument();

        await userEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));
        await expect.poll(() => save.mock.calls.length).toBe(2);
        expect(save.mock.lastCall?.[0]).toMatchObject({ known: 'unknown', name: '海の本' });
    });

    it('gives the Source a new title and a group', async () => {
        const api = createApiStub();
        await openStored(api);
        const [source] = await storedIn(api);
        await api.groups.create({ projectId: source!.projectId, name: '春' }, {});

        await choose('Rename');
        const field = await screen.findByRole('textbox', { name: 'Name' });
        expect(field).toHaveValue('旅の本');
        await userEvent.fill(field, '夜の本');
        await userEvent.click(screen.getByRole('button', { name: 'Save' }));
        expect(await screen.findByRole('heading', { name: '夜の本', level: 1 })).toBeVisible();
        await expect.poll(() => screen.queryByRole('textbox', { name: 'Name' })).toBeNull();
        await choose('Move to group', '春');

        await expect.poll(trail).toEqual(expect.arrayContaining([expect.stringContaining('春')]));
        await expect.poll(async () => (await storedIn(api))[0]?.groupId).toBeDefined();
        expect(await screen.findByText('Moved the Source')).toBeInTheDocument();
    });

    it('moves the Source to another Project and stays on it', async () => {
        const api = createApiStub();
        const other = await api.projects.create({ name: 'Moonrise' }, {});
        const { router } = await openStored(api);
        const [source] = await storedIn(api);

        await choose('Move to another Project', 'Moonrise');

        expect(await screen.findByText('Moved the Source')).toBeInTheDocument();
        expect(router.state.location.pathname).toBe(
            `/projects/${other.id}/sources/${source!.id}/reader`
        );
        expect(trail().join(' ')).toContain('Moonrise');
        expect(await words('旅')).toHaveLength(2);
        await expect(storedIn(api)).resolves.toEqual([]);
    });

    it('leaves the learner on the page that they opened during the move', async () => {
        const api = createApiStub();
        const moved = Promise.withResolvers<undefined>();
        const { router } = await openStored({
            ...api,
            sources: {
                ...api.sources,
                moveToProject: async (input, options) => {
                    await moved.promise;
                    await api.sources.moveToProject(input, options);
                }
            }
        });

        await choose('Move to another Project', 'J-pop lyrics');
        await router.navigate({ to: '/' });
        moved.resolve(undefined);

        expect(await screen.findByText('Moved the Source')).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/');
    });

    it('says why the Source stays in its Project', async () => {
        const api = createApiStub();
        const moveToProject = vi
            .fn<ApiStub['sources']['moveToProject']>()
            .mockRejectedValue(new ORPCError('source.projectGone'));
        await openStored({ ...api, sources: { ...api.sources, moveToProject } });

        await choose('Move to another Project', 'J-pop lyrics');

        expect(await screen.findByText(/source\.projectGone/)).toBeInTheDocument();
        expect(trail().join(' ')).toContain('Lantern Street');
    });

    it('deletes the Source and returns to the Sources of its Project', async () => {
        const api = createApiStub();
        // The refresh after the delete fails, and the Source is not listed all the same.
        const list = vi.fn<ApiStub['sources']['list']>(api.sources.list);
        const { router } = await openStored({ ...api, sources: { ...api.sources, list } });
        const address = router.state.location.pathname;

        await choose('Delete Source');
        await screen.findByRole('checkbox', { name: /Also delete 2 words/ });
        list.mockRejectedValue(new ORPCError('storage.failed'));
        await userEvent.click(screen.getByRole('button', { name: 'Delete Source' }));

        expect(await screen.findByRole('heading', { name: 'Sources', level: 2 })).toBeVisible();
        await expect.poll(() => screen.queryByRole('link', { name: '旅の本' })).toBeNull();
        await expect.poll(() => document.activeElement?.textContent).toBe('New group');
        list.mockImplementation(api.sources.list);
        await router.navigate({ to: address });
        expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeVisible();
    });
});
