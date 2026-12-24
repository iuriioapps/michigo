import type { ImportStep, ManifestInfo, TokenizerState } from '@michigo/core/schemas';
import { EventPublisher, ORPCError } from '@orpc/client';
import { act, screen, waitFor, within, waitForElementToBeRemoved } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { vi } from 'vitest';

import {
    type ApiStub,
    createApiStub,
    dataPath,
    renderRoute,
    runtimeInfo,
    startupStates,
    steps,
    tokenizerStates,
    manifestInfo
} from './render';
import { settled } from './settled';

import { readingOptionsKeys } from '../components/patterns/reading-options';
import { setAnkiStatus } from '../fake/anki-status';
import { emitBackground, setSystem } from '../fake/system';
import { setUpdateStatus } from '../fake/update';
import { projects } from '../fake/projects';

// Every fixture module, so a new one is covered without a list to keep up to date.
const fixtures = import.meta.glob<Record<string, unknown>>('../fake/*.ts', { eager: true });

// Ids and codes such as 'hoshi' or 'connected' stay out, so a raw code on screen still fails.
const codeKeys =
    /^(id|.*Ids?|format|layout|kind|status|scope|partOfSpeech|anki|targetSetOn|counting)$/u;

function strings(value: unknown, key = ''): string[] {
    if (typeof value === 'string') {
        return codeKeys.test(key) ? [] : [value];
    }
    if (typeof value === 'object' && value !== null) {
        return Object.entries(value).flatMap(([name, item]) =>
            strings(item, Array.isArray(value) ? key : name)
        );
    }

    return [];
}

/** What the fixtures and the stub put on screen: fixture text, a name's initial on the rail, runtime info. */
export const stubText = [
    '第1期',
    // The words that a selection joins.
    '魔法使いの',
    // The folder of a file in the import preview.
    'extras',
    '森の歌',
    // The long texts of a foreign Manifest.
    'x'.repeat(200),
    'y'.repeat(500),
    'z'.repeat(500),
    ...Object.values(fixtures).flatMap(module => strings(module)),
    ...projects.map(project => (Array.from(project.name)[0] ?? '').toUpperCase()),
    // The Reading options sample and the reader keys it names.
    'あ',
    // The queries the Search rows type.
    '魔法',
    'ぬるぽ',
    // The rest of the stored text after its word 旅.
    'の途中。',
    ...Object.values(readingOptionsKeys),
    runtimeInfo.platform,
    dataPath,
    ...runtimeInfo.modules.map(module => module.name)
];

function api() {
    return createApiStub();
}

// What the rows pick through a file picker, as a person picks in the system dialog.
const csvPick = () => new File(['expression,kana\n食べる,たべる'], 'known-words.csv');
const sourcePick = () => [new File(['雪'], '1.srt'), new File(['月'], '2.srt')];

/** An action that stays halfway. */
const neverEnding: ReturnType<typeof api>['words']['change'] = () =>
    Promise.resolve(
        (async function* () {
            yield { done: 1, total: 2 };
            await new Promise(() => undefined);
        })()
    );

/** The words of a stored Project, all selected. */
async function showStoredWords(stub: ReturnType<typeof api>) {
    const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
    await stub.sources.create({ projectId: id, title: '星降る森の旅人', text: '魔法' }, {});
    renderRoute(`/projects/${id}/words`, stub);
    await userEvent.click(await screen.findByRole('button', { name: /Select all/ }));
}

async function show(path: string, heading: RegExp) {
    // Each row starts with Anki connected and Michigo up to date; a row about another state sets it after.
    setAnkiStatus('connected');
    setUpdateStatus('upToDate');
    setSystem('reset');
    renderRoute(path, api());
    await screen.findByRole('heading', { name: heading, level: 1 });
}

/** Two files chosen in a Project, with these answers of main. */
async function showImport(imports: Partial<ApiStub['imports']>) {
    const stub = createApiStub();
    const { id: projectId } = await stub.projects.create({ name: '星降る森の旅人' }, {});
    await stub.groups.create({ projectId, name: 'Season 1' }, {});
    renderRoute(`/projects/${projectId}/sources`, {
        ...stub,
        imports: { ...stub.imports, ...imports }
    });
    await userEvent.click(await screen.findByRole('button', { name: /^\W*Import\W*$/ }));
    await userEvent.upload(await screen.findByLabelText(/Choose files/), sourcePick());
    await settled(await screen.findByRole('dialog'));
}

const longItems: ManifestInfo['items'] = [
    {
        id: 'long',
        kind: 'dictionary',
        title: 'x'.repeat(200),
        license: 'y'.repeat(500),
        credit: 'z'.repeat(500)
    }
];
const half = { doneBytes: 161_000_000, totalBytes: 384_000_000 };

function renderTokenizer(path: string, tokenizer: TokenizerState) {
    const stub = createApiStub();
    renderRoute(
        path,
        createApiStub({ tokenizer: { ...stub.tokenizer, state: tokenizerStates(tokenizer) } })
    );
}

/** Every screen and screen state, each rendered and settled. A new one adds a row here. */
export const screens: [name: string, render: () => Promise<void>][] = [
    [
        'the Projects page',
        async () => {
            await show('/', /Projects/);
            await screen.findAllByText(projects[0]?.name ?? '');
        }
    ],
    [
        'the Projects page on a first open',
        async () => {
            const stub = createApiStub();
            const list = vi.fn<typeof stub.projects.list>().mockResolvedValue([]);
            renderRoute('/', createApiStub({ projects: { ...stub.projects, list } }));
            await screen.findByRole('region', { name: /Get started/ });
        }
    ],
    [
        'a Project that was just made',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            renderRoute(`/projects/${id}/sources`, stub);
            await screen.findByRole('heading', { name: /星降る森の旅人/, level: 1 });
        }
    ],
    [
        'a stored Project with a Source',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            await stub.sources.create({ projectId: id, title: '星降る森の旅人', text: '魔法' }, {});
            renderRoute(`/projects/${id}/sources`, stub);
            await screen.findByRole('link', { name: '星降る森の旅人', current: false });
        }
    ],
    [
        'a stored Source with the Word detail',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            const source = await stub.sources.create(
                { projectId: id, title: '星降る森の旅人', text: '魔法' },
                {}
            );
            renderRoute(`/projects/${id}/sources/${source.id}/reader`, stub);
            await userEvent.click(await screen.findByRole('button', { name: '魔法使い' }));
            await screen.findByText('まほうつかい');
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the dialog that promotes a piece of a stored Source',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            const source = await stub.sources.create(
                { projectId: id, title: '星降る森の旅人', text: '魔法' },
                {}
            );
            renderRoute(`/projects/${id}/sources/${source.id}/reader`, stub);
            await userEvent.click(await screen.findByRole('button', { name: 'の' }));
            await userEvent.click(await screen.findByRole('button', { name: /Promote to word/ }));
            await screen.findByRole('textbox', { name: /Reading/ });
            await settled(document.body);
        }
    ],
    [
        'a selection that can become a Compound',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            const source = await stub.sources.create(
                { projectId: id, title: '星降る森の旅人', text: '魔法' },
                {}
            );
            renderRoute(`/projects/${id}/sources/${source.id}/reader`, stub);
            (await screen.findByRole('button', { name: '魔法使い' })).focus();
            await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
            await settled(await screen.findByRole('dialog', { name: /Make a Compound/ }));
        }
    ],
    [
        'the question before a Compound is deleted',
        async () => {
            const stub = createApiStub();
            await stub.words.make({ kind: 'compound', text: 'の', reading: 'の' }, {});
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            const source = await stub.sources.create(
                { projectId: id, title: '星降る森の旅人', text: '魔法' },
                {}
            );
            renderRoute(`/projects/${id}/sources/${source.id}/reader`, stub);
            await userEvent.click(await screen.findByRole('button', { name: 'の' }));
            await userEvent.click(await screen.findByRole('button', { name: /Delete Compound/ }));
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the Source menu of a stored Source',
        async () => {
            const stub = createApiStub();
            const { id: projectId } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            await stub.groups.create({ projectId, name: '第1期' }, {});
            const { id } = await stub.sources.create(
                { projectId, title: '森の歌', text: '魔法' },
                {}
            );
            renderRoute(`/projects/${projectId}/sources/${id}/reader`, stub);
            await userEvent.click(await screen.findByRole('button', { name: /Source menu/ }));
            await userEvent.click(await screen.findByRole('menuitem', { name: /Move to group/ }));
            await settled(await screen.findByRole('menu', { name: /Move to group/ }));
        }
    ],
    [
        'stored subtitles in the Reader',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            const source = await stub.sources.addFile(
                { projectId: id, path: '/Texts/星降る森の旅人.srt' },
                {}
            );
            renderRoute(`/projects/${id}/sources/${source.id}/reader`, stub);
            await screen.findByRole('button', { name: '魔法使い' });
        }
    ],
    [
        'the groups of a stored Project',
        async () => {
            const stub = createApiStub();
            const { id: projectId } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            const { id: groupId } = await stub.groups.create({ projectId, name: '第1期' }, {});
            await stub.sources.addFile({ projectId, groupId, path: '/Texts/第1話.srt' }, {});
            await stub.sources.create({ projectId, title: '森の歌', text: '魔法' }, {});
            renderRoute(`/projects/${projectId}/sources`, stub);
            await screen.findByRole('meter', { name: /第1期/ });
        }
    ],
    [
        'the Delete dialog of a stored Source',
        async () => {
            const stub = createApiStub();
            const { id: projectId } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            await stub.sources.create({ projectId, title: '森の歌', text: '魔法' }, {});
            renderRoute(`/projects/${projectId}/sources`, stub);
            await userEvent.click(await screen.findByRole('button', { name: /Menu for 森の歌/ }));
            await userEvent.click(await screen.findByRole('menuitem', { name: /Delete/ }));
            await userEvent.click(await screen.findByRole('checkbox', { name: /2 words/ }));
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the Coverage of a stored Source in its Project',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            await stub.sources.create({ projectId: id, title: '星降る森の旅人', text: '魔法' }, {});
            renderRoute(`/projects/${id}/sources`, stub);
            await screen.findByRole('meter');
        }
    ],
    [
        'the Words tab of a stored Project with a Source',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            await stub.sources.create({ projectId: id, title: '星降る森の旅人', text: '魔法' }, {});
            renderRoute(`/projects/${id}/words`, stub);
            await userEvent.click(await screen.findByRole('button', { name: /Scope/ }));
            await screen.findByRole('menuitemradio', { name: /星降る森の旅人/ });
            await settled(screen.getByRole('menu'));
        }
    ],
    [
        'a stored word beside the table',
        async () => {
            await showStoredWords(api());
            await userEvent.click(await screen.findByRole('button', { name: '魔法使い' }));
            await screen.findByRole('textbox', { name: /note/ });
            await settled(await screen.findByRole('dialog', { name: /Word detail/ }));
        }
    ],
    [
        'the values of a filter on the stored words',
        async () => {
            await showStoredWords(api());
            await userEvent.click(screen.getByRole('button', { name: /^\W*Filter\W*$/ }));
            await userEvent.click(await screen.findByRole('menuitem', { name: /Part of speech/ }));
            await screen.findByRole('menuitemcheckbox', { name: /Noun/ });
            // The page, because the menu that opened this one fades out meanwhile.
            await settled(document.body);
        }
    ],
    [
        'a search of the stored words that finds nothing',
        async () => {
            await showStoredWords(api());
            await userEvent.click(screen.getByRole('button', { name: /Search this table/ }));
            await userEvent.fill(await screen.findByRole('textbox'), 'ぬるぽ');
            await screen.findByText(/No words match/);
        }
    ],
    [
        'the question before the stored words are marked',
        async () => {
            await showStoredWords(api());
            await userEvent.click(screen.getByRole('button', { name: /Mark Known/ }));
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the question before the stored words are deleted',
        async () => {
            await showStoredWords(api());
            await userEvent.click(screen.getByRole('button', { name: /^\W*Delete\W*$/ }));
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the progress of an action on the stored words',
        async () => {
            const stub = api();
            await showStoredWords({ ...stub, words: { ...stub.words, change: neverEnding } });
            await userEvent.click(screen.getByRole('button', { name: /Mark Known/ }));
            await userEvent.click(await screen.findByRole('button', { name: /Mark 2 words/ }));
            await screen.findByRole('progressbar');
            await waitForElementToBeRemoved(() => screen.queryByRole('alertdialog'));
        }
    ],
    [
        'a pasted text without Japanese',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            const create = vi
                .fn<typeof stub.sources.create>()
                .mockRejectedValue(new ORPCError('source.noJapanese'));
            renderRoute(
                `/projects/${id}/sources`,
                createApiStub({
                    projects: stub.projects,
                    sources: { ...stub.sources, create }
                })
            );
            await userEvent.click(await screen.findByRole('button', { name: /^\W*Import\W*$/ }));
            await userEvent.click(await screen.findByRole('button', { name: /Paste text/ }));
            await userEvent.fill(await screen.findByRole('textbox', { name: /^\W*Text/ }), '魔法');
            await userEvent.click(screen.getByRole('button', { name: /Add Source/ }));
            await screen.findByRole('alert');
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'a file that is being read',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            const { promise } = Promise.withResolvers<never>();
            renderRoute(
                `/projects/${id}/sources`,
                createApiStub({
                    projects: stub.projects,
                    sources: { ...stub.sources, addFile: () => promise }
                })
            );
            await userEvent.click(await screen.findByRole('button', { name: /^\W*Import\W*$/ }));
            await userEvent.upload(
                await screen.findByLabelText(/Choose files/),
                new File(['a'], '星降る森の旅人')
            );
            await screen.findByText('星降る森の旅人', { selector: 'output *' });
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'a file without Japanese',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            const addFile = vi
                .fn<typeof stub.sources.addFile>()
                .mockRejectedValue(new ORPCError('source.noJapanese'));
            renderRoute(
                `/projects/${id}/sources`,
                createApiStub({
                    projects: stub.projects,
                    sources: { ...stub.sources, addFile }
                })
            );
            await userEvent.click(await screen.findByRole('button', { name: /^\W*Import\W*$/ }));
            await userEvent.upload(
                await screen.findByLabelText(/Choose files/),
                new File(['a'], '星降る森の旅人')
            );
            await screen.findByText(/found no Japanese in/);
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the New Project dialog',
        async () => {
            await show('/', /Projects/);
            await userEvent.click(
                within(screen.getByRole('main')).getByRole('button', { name: /New Project/ })
            );
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the collapsed sidebar',
        async () => {
            await show('/', /Projects/);
            await userEvent.click(screen.getByRole('button', { name: /Collapse sidebar/ }));
            await screen.findByRole('button', { name: /Expand sidebar/ });
        }
    ],
    [
        'the Word Bank',
        async () => {
            await show('/words', /Word Bank/);
            await screen.findByRole('table', { name: /Words/ });
        }
    ],
    [
        'the Word Bank without words',
        async () => {
            const stub = createApiStub();
            const run = crypto.randomUUID();
            for await (const _ of await stub.words.change(
                { run, kind: 'delete', ids: [1, 2] },
                {}
            )) {
                // Until both words are gone.
            }
            renderRoute('/words', stub);
            await screen.findByText(/add a Source to a Project/);
        }
    ],
    [
        'the Add word dialog with several parts',
        async () => {
            await show('/words', /Word Bank/);
            await userEvent.click(screen.getByRole('button', { name: /Add word/ }));
            await userEvent.type(
                await screen.findByRole('textbox', { name: /Word or text/ }),
                '冒険の旅'
            );
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the CSV import mapping',
        async () => {
            await show('/words', /Word Bank/);
            await userEvent.click(screen.getByRole('button', { name: /Import CSV/ }));
            await userEvent.upload(await screen.findByLabelText(/Choose a file/), csvPick());
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the Add Sources preview',
        async () => {
            await showImport({});
            await screen.findByRole('button', { name: /Import 59 files/ });
        }
    ],
    [
        'the Paste text dialog',
        async () => {
            await show('/projects/hoshi/sources', /星降る森の旅人/);
            await userEvent.click(await screen.findByRole('button', { name: /^\W*Import\W*$/ }));
            await userEvent.click(await screen.findByRole('button', { name: /Paste text/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the CSV import preview',
        async () => {
            await show('/words', /Word Bank/);
            await userEvent.click(screen.getByRole('button', { name: /Import CSV/ }));
            await userEvent.upload(await screen.findByLabelText(/Choose a file/), csvPick());
            await userEvent.click(await screen.findByRole('button', { name: /Preview/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the Update from Anki preview',
        async () => {
            await show('/words', /Word Bank/);
            await userEvent.click(screen.getByRole('button', { name: /Update from Anki/ }));
            await userEvent.click(await screen.findByRole('button', { name: /Continue/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'Word Lists',
        async () => {
            await show('/lists', /Word Lists/);
            await screen.findByRole('heading', { name: /Names/, level: 2 });
        }
    ],
    [
        'the Delete Word List dialog',
        async () => {
            await show('/lists/cooking', /Word Lists/);
            await userEvent.click(await screen.findByRole('button', { name: /Delete list/ }));
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the Lists tab of a Project',
        async () => {
            await show('/projects/hoshi/lists/magic', /星降る森の旅人/);
            await screen.findByRole('heading', { name: /Magic words/, level: 2 });
        }
    ],
    ['the Card Queue', () => show('/queue', /Card Queue/)],
    [
        'the Card Queue while Anki is closed',
        async () => {
            await show('/queue', /Card Queue/);
            act(() => {
                setAnkiStatus('closed');
            });
            await screen.findByText(/Anki is not running/);
        }
    ],
    [
        'the Card Queue while Anki is off',
        async () => {
            await show('/queue', /Card Queue/);
            act(() => {
                setAnkiStatus('off');
            });
            await screen.findByRole('heading', { name: /Anki is off/ });
        }
    ],
    [
        'the Card Queue Send result',
        async () => {
            await show('/queue', /Card Queue/);
            await userEvent.click(screen.getByRole('button', { name: /Send all/ }));
            await screen.findByRole('heading', { name: /created/ }, { timeout: 5000 });
            await settled(await screen.findByRole('dialog'));
        }
    ],
    ['Search', () => show('/search?q=魔法', /Search/)],
    ['Search with no match', () => show('/search?q=ぬるぽ', /Search/)],
    [
        'an empty Card Queue',
        async () => {
            await show('/queue', /Card Queue/);
            await userEvent.click(
                screen.getByRole('checkbox', { name: /Select all Queued cards/ })
            );
            await userEvent.click(screen.getByRole('button', { name: /Remove/ }));
            await screen.findByRole('heading', { name: /No Queued cards/ });
            // The row is the empty state: close the Remove toast and wait until it is gone.
            // Base UI hides the close button from assistive tech until the stack expands, so it
            // has no name to find it by; it is the toast's only button.
            const toast = await screen.findByText(/Removed 12 Queued cards/);
            const close = toast.closest(':has(> button)')?.querySelector(':scope > button');

            if (close === null || close === undefined) {
                throw new Error('The toast has no close button');
            }
            await userEvent.click(close);
            await waitFor(() => {
                if (screen.queryByText(/Removed 12 Queued cards/) !== null) {
                    throw new Error('The toast is still open');
                }
            });
        }
    ],
    [
        'the Card Queue format menu',
        async () => {
            await show('/queue', /Card Queue/);
            await userEvent.click(screen.getByRole('button', { name: /Card format/ }));
            await settled(await screen.findByRole('menu'));
        }
    ],
    [
        'a Project on its Sources tab',
        async () => {
            await show('/projects/hoshi', /星降る森の旅人/);
            await screen.findByRole('link', { name: /第1話/ });
        }
    ],
    [
        'the Delete Source dialog',
        async () => {
            await show('/projects/jpop/sources', /J-pop lyrics/);
            await userEvent.click(await screen.findByRole('button', { name: /夜明けの歌/ }));
            await userEvent.click(await screen.findByRole('menuitem', { name: /Delete/ }));
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the New group dialog',
        async () => {
            await show('/projects/kaze/sources', /風の図書館/);
            await userEvent.click(screen.getByRole('button', { name: /New group/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the coverage details of a Project',
        async () => {
            await show('/projects/hoshi/sources', /星降る森の旅人/);
            await userEvent.click(screen.getByRole('button', { name: /Coverage/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the Settings tab of a Project',
        async () => {
            await show('/projects/jpop/settings', /J-pop lyrics/);
            await screen.findByRole('radio', { name: /Pooled/ });
        }
    ],
    [
        'the Settings tab of a stored Project',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            renderRoute(`/projects/${id}/settings`, stub);
            const target = await waitFor(() =>
                screen.getByRole<HTMLInputElement>('textbox', { name: /Coverage target/ })
            );
            await userEvent.fill(target, '0');
            await userEvent.tab();
            await screen.findByText(/Enter a whole number/);
        }
    ],
    [
        'the Delete Project dialog that takes words along',
        async () => {
            const stub = createApiStub();
            const { id } = await stub.projects.create({ name: '星降る森の旅人' }, {});
            await stub.sources.create({ projectId: id, title: '星降る森の旅人', text: '魔法' }, {});
            renderRoute(`/projects/${id}/settings`, stub);
            await userEvent.click(await screen.findByRole('button', { name: /Delete Project/ }));
            await userEvent.click(await screen.findByRole('checkbox'));
            await screen.findByText(/Your Word Bank loses/);
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the Delete Project dialog',
        async () => {
            await show('/projects/hoshi/settings', /星降る森の旅人/);
            await userEvent.click(screen.getByRole('button', { name: /Delete Project/ }));
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the Words tab of a Project',
        async () => {
            await show('/projects/hoshi/words', /星降る森の旅人/);
            await screen.findByRole('button', { name: '魔法' });
        }
    ],
    [
        'a word in the side panel',
        async () => {
            await show('/projects/hoshi/words', /星降る森の旅人/);
            await userEvent.click(await screen.findByRole('button', { name: '雪' }));
            await screen.findByRole('dialog', { name: /Word detail/ });
        }
    ],
    [
        'a selection and an open filter pill',
        async () => {
            await show('/projects/hoshi/words', /星降る森の旅人/);
            await userEvent.click(await screen.findByRole('checkbox', { name: /Select 魔法⟧?$/ }));
            await userEvent.click(screen.getByRole('button', { name: /Filter/ }));
            await userEvent.click(await screen.findByRole('menuitem', { name: /JLPT level/ }));
            await settled(await screen.findByRole('menu'));
        }
    ],
    [
        'a Source in the Reader',
        async () => {
            await show('/projects/hoshi/sources/notes-1', /旅のメモ/);
            await screen.findByRole('button', { name: /魔法使い/ });
        }
    ],
    [
        'subtitles in the Reader',
        async () => {
            await show('/projects/hoshi/sources/s1e01', /第1話/);
            await screen.findByRole('button', { name: /魔法使い/ });
        }
    ],
    [
        'a word open beside the Reader',
        async () => {
            await show('/projects/hoshi/sources/notes-1', /旅のメモ/);
            await userEvent.click(await screen.findByRole('button', { name: /魔法使い/ }));
            await screen.findByRole('dialog', { name: /Word detail/ });
        }
    ],
    [
        'the Grammar Pattern popover',
        async () => {
            await show('/projects/hoshi/sources/s1e02', /第2話/);
            await userEvent.click(await screen.findByRole('button', { name: /てしまって/ }));
            await settled(await screen.findByRole('dialog', { name: /Grammar Pattern/ }));
        }
    ],
    [
        'Reading options in the Reader',
        async () => {
            await show('/projects/hoshi/sources/notes-1', /旅のメモ/);
            await userEvent.click(screen.getByRole('button', { name: /Reading options/ }));
            await settled(await screen.findByRole('dialog', { name: /Reading options/ }));
        }
    ],
    [
        'the Source menu',
        async () => {
            await show('/projects/hoshi/sources/notes-1', /旅のメモ/);
            await userEvent.click(screen.getByRole('button', { name: /Source menu/ }));
            await settled(await screen.findByRole('menu'));
        }
    ],
    [
        'the Grammar tab of a Project',
        async () => {
            await show('/projects/hoshi/grammar', /星降る森の旅人/);
            await screen.findByRole('region', { name: /Unknown patterns/ });
        }
    ],
    [
        'the Grammar tab of a Source',
        async () => {
            await show('/projects/hoshi/sources/notes-1/grammar', /旅のメモ/);
            await screen.findByRole('region', { name: /Known patterns/ });
        }
    ],
    [
        'the Words tab of a Source',
        async () => {
            await show('/projects/hoshi/sources/notes-1/words', /旅のメモ/);
            await screen.findByRole('table', { name: /Words/ });
        }
    ],
    ['a missing project', () => show('/projects/missing', /Project not found/)],
    ['a missing page', () => show('/no-such-page', /Page not found/)],
    [
        'Settings, General',
        async () => {
            await show('/settings/general', /Settings/);
            // The data folder comes from main a moment after the page.
            await screen.findByText(dataPath);
        }
    ],
    ['Settings, Reference data', () => show('/settings/reference', /Settings/)],
    ['Settings, Backup', () => show('/settings/backup', /Settings/)],
    [
        'the Restore Snapshot dialog',
        async () => {
            await show('/settings/backup', /Settings/);
            await userEvent.click(
                screen.getAllByRole('button', { name: /^\W*Restore the Snapshot of/ })[0]!
            );
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    ['Settings, Audio Sources', () => show('/settings/audio', /Settings/)],
    ['Settings, Anki', () => show('/settings/anki', /Settings/)],
    ...(
        [
            [
                'database in use',
                { state: 'failed', code: 'storage.inUse' },
                /Another process is using/
            ],
            [
                'database from a newer Michigo',
                { state: 'failed', code: 'storage.newer' },
                /Update Michigo/
            ],
            [
                'database that does not open',
                { state: 'failed', code: 'storage.failed' },
                /Something went wrong/
            ],
            ['data update', { state: 'migrating', percent: 40 }, /Updating your data/]
        ] as const
    ).map(([state, startup, heading]): [name: string, render: () => Promise<void>] => [
        `Start-up: ${state}`,
        async () => {
            const stub = createApiStub();
            renderRoute(
                '/',
                createApiStub({ app: { ...stub.app, startup: startupStates(startup) } })
            );
            await screen.findByRole('heading', { name: heading, level: 1 });
        }
    ]),
    ...(
        [
            ['downloads', { state: 'downloading' }],
            ['installs', { state: 'installing' }],
            ['fails', { state: 'failed', code: 'download.noConnection' }]
        ] as const
    ).map(([state, tokenizer]): [name: string, render: () => Promise<void>] => [
        `Start-up: a new Tokenizer dictionary build ${state}`,
        async () => {
            renderTokenizer('/', { ...half, ...tokenizer, update: true });
            await screen.findByRole('heading', { name: /new Tokenizer dictionary/, level: 1 });
        }
    ]),
    ...(
        [
            ['a Source loads again', 'sourceReload', /Loading Source/],
            ['a Project recounts', 'recount', /Recounting 2 of 28 Sources/],
            ['Grammar detected again', 'grammar', /new Grammar Patterns/],
            ['Reference data installed', 'referenceInstalled', /Meanings now show/],
            ['a Reference data update', 'referenceUpdate', /An update for JMdict/]
        ] as const
    ).map(([state, event, text]): [name: string, render: () => Promise<void>] => [
        `the toast when ${state}`,
        async () => {
            await show('/projects/hoshi/sources', /星降る森の旅人/);
            act(() => {
                emitBackground(event);
            });
            await screen.findByText(text);
            await settled(screen.getByRole('region', { name: /Notifications/ }));
        }
    ]),
    [
        'Settings, Audio Sources on a system without a voice',
        async () => {
            await show('/settings/audio', /Settings/);
            act(() => {
                setSystem({ systemVoice: false });
            });
            await screen.findByText(/This system has no voice/);
        }
    ],
    [
        'Settings, Audio Sources, the warning without a keyring',
        async () => {
            await show('/settings/audio', /Settings/);
            act(() => {
                setSystem({ keyring: false });
            });
            await userEvent.type(screen.getByRole('textbox', { name: /Access key ID/ }), 'AKIA');
            await userEvent.fill(screen.getByLabelText(/Secret key/), 'secret');
            await userEvent.tab();
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the update notice on start',
        async () => {
            await show('/', /Projects/);
            act(() => {
                setUpdateStatus('available');
            });
            await screen.findByText(/Michigo 1\.1\.0 is available/);
            await settled(screen.getByRole('region', { name: /Notifications/ }));
        }
    ],
    [
        'Settings, About with an update available',
        async () => {
            await show('/settings/about', /Settings/);
            act(() => {
                setUpdateStatus('available');
            });
            await within(screen.getByRole('main')).findByRole('button', { name: /Download/ });
            await settled(screen.getByRole('region', { name: /Notifications/ }));
        }
    ],
    [
        'Settings, About when the update check failed',
        async () => {
            await show('/settings/about', /Settings/);
            act(() => {
                setUpdateStatus('failed');
            });
            await screen.findByText(/Failed to check for updates/);
        }
    ],
    ['First start, installed', () => show('/setup', /Set up Michigo/)],
    ...(
        [
            ['while it downloads', { state: 'downloading', secondsLeft: 190 }, /minutes left/],
            ['while it installs', { state: 'installing' }, /Installing/],
            [
                'with no connection',
                { state: 'failed', code: 'download.noConnection' },
                /could not reach the download/
            ],
            [
                'with an interrupted download',
                { state: 'failed', code: 'download.failed' },
                /stopped before it was complete/
            ],
            [
                'with too little disk space',
                {
                    state: 'failed',
                    code: 'download.noSpace',
                    disk: { neededBytes: 1_300_000_000, freeBytes: 900_000_000 }
                },
                /free disk space/
            ],
            [
                'with a file that does not match',
                { state: 'failed', code: 'download.wrongHash' },
                /not the one this version/
            ],
            [
                'with a folder that it cannot write',
                { state: 'failed', code: 'download.notSaved' },
                /could not save/
            ]
        ] as const
    ).map(([state, tokenizer, text]): [name: string, render: () => Promise<void>] => [
        `First start ${state}`,
        async () => {
            renderTokenizer('/setup', { ...half, ...tokenizer, update: false });
            await screen.findByText(text);
        }
    ]),
    ...(
        [
            ['an unreachable Manifest', { problem: 'manifest.unreachable' }, /could not read/],
            ['a newer Manifest', { problem: 'manifest.newer' }, /needs a newer Michigo/],
            ['an empty Manifest', { items: [] }, /lists no Reference data/],
            ['a Manifest with very long texts', { items: longItems }, /^x+$/]
        ] satisfies [string, Partial<ManifestInfo>, RegExp][]
    ).map(([state, changes, text]): [name: string, render: () => Promise<void>] => [
        `First start with ${state}`,
        async () => {
            renderRoute(
                '/setup',
                createApiStub({
                    manifest: { get: () => Promise.resolve({ ...manifestInfo, ...changes }) }
                })
            );
            await screen.findByText(text);
        }
    ]),
    [
        'First start, the address of another Manifest',
        async () => {
            await show('/setup', /Set up Michigo/);
            await userEvent.click(screen.getByRole('button', { name: /Use another Manifest/ }));
            const dialog = await screen.findByRole('dialog');
            await userEvent.type(within(dialog).getByRole('textbox'), 'http://example.org');
            await userEvent.keyboard('{Enter}');
            await within(dialog).findByText(/Enter an address/);
            await settled(dialog);
        }
    ],
    [
        'First start, the warning for another Manifest',
        async () => {
            await show('/setup', /Set up Michigo/);
            await userEvent.click(screen.getByRole('button', { name: /Use another Manifest/ }));
            await userEvent.type(await screen.findByRole('textbox'), manifestInfo.url);
            await userEvent.keyboard('{Enter}');
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the Add Sources drop zone',
        async () => {
            await show('/projects/hoshi/sources', /星降る森の旅人/);
            await userEvent.click(await screen.findByRole('button', { name: /^\W*Import\W*$/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'Add Sources while the files are read',
        async () => {
            await showImport({
                plan: async () =>
                    (async function* () {
                        yield { kind: 'progress' as const, done: 12, total: 48 };
                        await new Promise(() => undefined);
                    })()
            });
            await waitFor(() => screen.getByRole('progressbar'));
        }
    ],
    [
        'Add Sources while the files import',
        async () => {
            await showImport({
                run: async ({ files }) =>
                    (async function* () {
                        yield { id: files[0]?.id ?? '' };
                        await new Promise(() => undefined);
                    })()
            });
            await userEvent.click(await screen.findByRole('button', { name: /Import 59 files/ }));
            await screen.findByRole('heading', { name: /Importing 2 of 59/ });
            await userEvent.click(screen.getByRole('button', { name: /^\W*Cancel\W*$/ }));
            await settled(screen.getByRole('dialog'));
        }
    ],
    [
        'the Add Sources summary',
        async () => {
            const codes = ['source.changed', 'source.unreadable', 'storage.failed'];
            await showImport({
                run: async ({ files }) =>
                    steps<ImportStep>(...files.map(({ id }, index) => ({ id, code: codes[index] })))
            });
            await userEvent.click(await screen.findByRole('button', { name: /Import 59 files/ }));
            await screen.findByRole('heading', { name: /56 imported, 6 skipped, 3 failed/ });
            await settled(screen.getByRole('dialog'));
        }
    ],
    [
        'the CSV import result',
        async () => {
            await show('/words', /Word Bank/);
            await userEvent.click(screen.getByRole('button', { name: /Import CSV/ }));
            await userEvent.upload(await screen.findByLabelText(/Choose a file/), csvPick());
            await userEvent.click(await screen.findByRole('button', { name: /Preview/ }));
            await userEvent.click(await screen.findByRole('button', { name: /Import \d+ words/ }));
            await settled(await screen.findByRole('dialog', { name: /Import finished/ }));
        }
    ],
    [
        'the Update from Anki rule',
        async () => {
            await show('/words', /Word Bank/);
            await userEvent.click(screen.getByRole('button', { name: /Update from Anki/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the Card Queue while a Send runs',
        async () => {
            await show('/queue', /Card Queue/);
            vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
            await userEvent.click(screen.getByRole('button', { name: /Send all/ }));
            act(() => {
                vi.advanceTimersByTime(250 * 3);
            });
            await settled(await screen.findByRole('dialog'));
            await screen.findByRole('button', { name: /Stop/ });
        }
    ],
    [
        'the Card preview',
        async () => {
            await show('/queue', /Card Queue/);
            await userEvent.click(await screen.findByRole('button', { name: '冒険' }));
            await screen.findByRole('complementary', { name: /Card preview/ });
        }
    ],
    [
        'the Card preview over the table in a narrow window',
        async () => {
            // The screens test puts the window size back.
            await page.viewport(900, 750);
            await show('/queue', /Card Queue/);
            await userEvent.click(await screen.findByRole('button', { name: '冒険' }));
            await settled(await screen.findByRole('dialog', { name: /Card preview/ }));
        }
    ],
    [
        'the Card Queue with a format that has no deck',
        async () => {
            await show('/queue', /Card Queue/);
            await userEvent.click(screen.getByRole('button', { name: /Card format/ }));
            await userEvent.click(
                await screen.findByRole('menuitemradio', { name: /Reading note/ })
            );
            await screen.findByText(/has no deck and no note type yet/);
            await settled(document.body);
        }
    ],
    [
        'the Rename Source dialog',
        async () => {
            await show('/projects/jpop/sources', /J-pop lyrics/);
            await userEvent.click(await screen.findByRole('button', { name: /Menu for 海辺の歌/ }));
            await userEvent.click(await screen.findByRole('menuitem', { name: /^\W*Rename\W*$/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the Rename group dialog',
        async () => {
            await show('/projects/hoshi/sources', /星降る森の旅人/);
            await userEvent.click(await screen.findByRole('button', { name: /Menu for Season 2/ }));
            await userEvent.click(await screen.findByRole('menuitem', { name: /^\W*Rename\W*$/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the Delete group dialog',
        async () => {
            await show('/projects/hoshi/sources', /星降る森の旅人/);
            await userEvent.click(await screen.findByRole('button', { name: /Menu for Season 2/ }));
            await userEvent.click(await screen.findByRole('menuitem', { name: /Delete group/ }));
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the Rename dialog of a Source page',
        async () => {
            await show('/projects/hoshi/sources/notes-1', /旅のメモ/);
            await userEvent.click(screen.getByRole('button', { name: /Source menu/ }));
            await userEvent.click(await screen.findByRole('menuitem', { name: /^\W*Rename\W*$/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the Delete dialog of a Source page',
        async () => {
            await show('/projects/hoshi/sources/notes-1', /旅のメモ/);
            await userEvent.click(screen.getByRole('button', { name: /Source menu/ }));
            await userEvent.click(await screen.findByRole('menuitem', { name: /Delete Source/ }));
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the Move to group menu of a Source page',
        async () => {
            await show('/projects/hoshi/sources/notes-1', /旅のメモ/);
            await userEvent.click(screen.getByRole('button', { name: /Source menu/ }));
            await userEvent.click(await screen.findByRole('menuitem', { name: /Move to group/ }));
            await settled(await screen.findByRole('menu', { name: /Move to group/ }));
        }
    ],
    [
        'a custom Word List',
        async () => {
            await show('/lists/cooking', /Word Lists/);
            await screen.findByRole('heading', { name: /Cooking/, level: 2 });
        }
    ],
    [
        'the New Word List dialog',
        async () => {
            await show('/lists', /Word Lists/);
            await userEvent.click(await screen.findByRole('button', { name: /New Word List/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the Rename Word List dialog',
        async () => {
            await show('/lists/cooking', /Word Lists/);
            await userEvent.click(await screen.findByRole('button', { name: /^\W*Rename\W*$/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the Add word dialog of a Word List',
        async () => {
            await show('/lists/cooking', /Word Lists/);
            await userEvent.click(await screen.findByRole('button', { name: /Add word/ }));
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the Delete words dialog',
        async () => {
            await show('/projects/hoshi/words', /星降る森の旅人/);
            await userEvent.click(await screen.findByRole('checkbox', { name: /Select 魔法⟧?$/ }));
            await userEvent.click(screen.getByRole('button', { name: /^\W*Delete\W*$/ }));
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the Add to Word List menu',
        async () => {
            await show('/projects/hoshi/words', /星降る森の旅人/);
            await userEvent.click(await screen.findByRole('checkbox', { name: /Select 魔法⟧?$/ }));
            await userEvent.click(screen.getByRole('button', { name: /Add to Word List/ }));
            await settled(await screen.findByRole('menu'));
        }
    ],
    [
        'the search of a word view',
        async () => {
            await show('/projects/hoshi/words', /星降る森の旅人/);
            await userEvent.click(await screen.findByRole('button', { name: /Search this table/ }));
            await screen.findByRole('textbox', { name: /Search this table/ });
        }
    ],
    [
        'the unknown words beside the Reader in an ultrawide window',
        async () => {
            // The screens test puts the window size back.
            await page.viewport(3440, 1440);
            await show('/projects/hoshi/sources/notes-1', /旅のメモ/);
            const column = await screen.findByRole('complementary', { name: /Unknown words/ });
            await userEvent.click(within(column).getByRole('button', { name: '魔法' }));
            await settled(await screen.findByRole('dialog', { name: /Word detail/ }));
        }
    ],
    ['a missing Source', () => show('/projects/hoshi/sources/nope', /Page not found/)],
    ['a missing Word List', () => show('/lists/nope', /Page not found/)],
    [
        'the Restore from a Backup dialog',
        async () => {
            await show('/settings/backup', /Settings/);
            await userEvent.upload(
                await screen.findByLabelText(/Restore from a Backup/),
                new File(['zip'], 'backup.zip')
            );
            await settled(await screen.findByRole('alertdialog'));
        }
    ],
    [
        'the Anki marker menu',
        async () => {
            await show('/settings/anki', /Settings/);
            await userEvent.click(screen.getByRole('button', { name: /Insert marker/ }));
            await settled(await screen.findByRole('menu'));
        }
    ],
    [
        'the error screen',
        async () => {
            const errors = new EventPublisher<{ error: string }>();
            const stub = createApiStub();
            renderRoute(
                '/',
                createApiStub({
                    app: { ...stub.app, errors: () => Promise.resolve(errors.subscribe('error')) }
                })
            );
            // The page subscribes through the async client, so wait until it listens.
            await waitFor(() => {
                if (errors.size !== 1) {
                    throw new Error('The page does not listen yet');
                }
            });
            act(() => {
                errors.publish('error', 'main.uncaught');
            });
            await screen.findByRole('button', { name: /Copy diagnostics/ });
        }
    ],
    [
        'Settings, About',
        async () => {
            renderRoute('/settings/about', api());
            await screen.findByText('@michigo/vocab');
        }
    ],
    [
        'a failed call',
        async () => {
            renderRoute(
                '/settings/about',
                createApiStub({
                    app: {
                        ...createApiStub().app,
                        info: () => Promise.reject(new ORPCError('INTERNAL_SERVER_ERROR'))
                    }
                })
            );
            await screen.findByText(/INTERNAL_SERVER_ERROR/);
        }
    ]
];
