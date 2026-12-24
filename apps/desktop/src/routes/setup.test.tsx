import type { ManifestInfo, TokenizerState } from '@michigo/core/schemas';
import { EventPublisher, ORPCError } from '@orpc/client';
import { act, screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { createApiStub, manifestInfo, renderRoute } from '../test/render';

const progress = { update: false, doneBytes: 161_000_000, totalBytes: 384_000_000 };

/** A dictionary whose states the test sends, as main does. */
function controlled(first: TokenizerState) {
    const states = new EventPublisher<{ state: TokenizerState }>();
    const stub = createApiStub();
    const retry = vi.fn<typeof stub.tokenizer.retry>().mockResolvedValue();
    const state = async () => {
        const stream = states.subscribe('state');
        states.publish('state', first);

        return stream;
    };

    return {
        api: createApiStub({ tokenizer: { state, retry } }),
        retry,
        send: (next: TokenizerState) => {
            act(() => {
                states.publish('state', next);
            });
        }
    };
}

const bar = () => screen.getByRole('progressbar', { name: 'Tokenizer dictionary' });

/** A stream that sends these states and then breaks. */
const lost = (...states: TokenizerState[]) => {
    const stub = createApiStub();
    const state = vi.fn<typeof stub.tokenizer.state>(async () =>
        (async function* () {
            yield* states;
            throw new ORPCError('INTERNAL_SERVER_ERROR');
        })()
    );

    return { state, api: createApiStub({ tokenizer: { ...stub.tokenizer, state } }) };
};

describe('First start', () => {
    it('opens a new install on the first start, whatever page it asks for', async () => {
        const { api } = controlled({ state: 'downloading', ...progress });
        const { router } = renderRoute('/words', api);

        expect(await screen.findByRole('heading', { name: 'Set up Michigo' })).toBeVisible();
        expect(router.state.location.pathname).toBe('/setup');
        // The first start comes before the app: no sidebar.
        expect(screen.queryByRole('link', { name: /Word Bank/ })).not.toBeInTheDocument();
    });

    it('shows the progress, and the time once main knows it', async () => {
        const { api, send } = controlled({ state: 'downloading', ...progress });
        renderRoute('/setup', api);

        await expect.poll(() => bar().getAttribute('aria-valuetext')).toBe('161 of 384 MB');
        expect(screen.queryByText(/left/)).not.toBeInTheDocument();

        send({ state: 'downloading', ...progress, secondsLeft: 181 });
        expect(await screen.findByText('about 3 minutes left')).toBeVisible();

        send({ state: 'installing', update: false, doneBytes: 500, totalBytes: 1000 });
        await expect.poll(() => bar().getAttribute('aria-valuetext')).toBe('50%');
    });

    it('tells why the download stopped, and asks main to go on', async () => {
        const user = userEvent.setup();
        const { api, retry, send } = controlled({
            state: 'failed',
            code: 'download.failed',
            ...progress
        });
        renderRoute('/setup', api);

        expect(await screen.findByRole('alert')).toHaveTextContent(
            '161 MB of 384 MB are kept. Retry continues from there.'
        );
        await user.click(screen.getByRole('button', { name: 'Retry' }));
        expect(retry).toHaveBeenCalledOnce();
        // The button goes away, and the focus must not.
        expect(screen.getByRole('heading', { name: 'Set up Michigo' })).toHaveFocus();

        send({ state: 'downloading', ...progress });
        await expect.poll(() => screen.queryByRole('alert')).toBeNull();
    });

    it('reads the Manifest again on a retry, which failed for the same reason', async () => {
        const user = userEvent.setup();
        const { api } = controlled({ state: 'failed', code: 'download.noConnection', ...progress });
        const get = vi
            .fn<typeof api.manifest.get>()
            .mockResolvedValue(manifestInfo)
            .mockResolvedValueOnce({ ...manifestInfo, problem: 'manifest.unreachable' });
        renderRoute('/setup', { ...api, manifest: { get } });
        const notice = /Michigo could not read the Manifest/u;
        await screen.findByText(notice);

        await user.click(screen.getByRole('button', { name: 'Retry' }));

        await expect.poll(() => screen.queryByText(notice)).toBeNull();
    });

    it('opens Michigo only once the Tokenizer dictionary is installed', async () => {
        const user = userEvent.setup();
        const { api, send } = controlled({ state: 'installing', ...progress });
        const { router } = renderRoute('/setup', api);

        const open = await screen.findByRole('button', { name: 'Open Michigo' });
        expect(open).toHaveAttribute('aria-disabled', 'true');
        expect(open).toHaveAccessibleDescription(
            'Open Michigo turns on when the Tokenizer dictionary is installed. Reference data can finish later.'
        );

        send({ state: 'ready' });
        await expect.poll(() => open.getAttribute('aria-disabled')).toBeNull();
        expect(screen.getAllByRole('status').map(status => status.textContent)).toContain(
            'The Tokenizer dictionary is installed. Michigo can open.'
        );
        await user.click(open);

        await expect.poll(() => router.state.location.pathname).toBe('/');
    });
});

describe('the stream of the Tokenizer dictionary', () => {
    it('keeps the open page when it breaks after the start', async () => {
        const { api } = lost({ state: 'ready' });
        const { queryClient } = renderRoute('/words', api);

        await expect
            .poll(() =>
                queryClient
                    .getQueryCache()
                    .getAll()
                    .some(query => query.state.error)
            )
            .toBe(true);
        expect(screen.getByRole('heading', { name: 'Word Bank', level: 1 })).toBeVisible();
    });

    it('says so when it breaks before, and asks again', async () => {
        const user = userEvent.setup();
        const { api, state } = lost();
        renderRoute('/words', api);

        expect(await screen.findByRole('alert')).toHaveTextContent(
            'could not check the Tokenizer dictionary'
        );
        state.mockImplementation(createApiStub().tokenizer.state);
        await user.click(screen.getByRole('button', { name: 'Try again' }));
        expect(await screen.findByRole('heading', { name: 'Word Bank', level: 1 })).toBeVisible();
    });
});

describe('the Reference data of the first start', () => {
    const address = 'https://manifests.example.org/m.json';

    it('stores what the learner turns off, and shows it again', async () => {
        const user = userEvent.setup();
        const api = createApiStub();
        const { unmount } = renderRoute('/setup', api);

        const jmdict = await screen.findByRole('checkbox', { name: 'Download JMdict (English)' });
        const jiten = screen.getByRole('checkbox', { name: 'Download Jiten global list' });
        expect(jmdict).toBeChecked();
        await user.click(jmdict);
        await user.click(jiten);
        await user.click(jiten);
        await expect
            .poll(async () => api.settings.get(undefined, {}))
            .toMatchObject({ skippedReferenceData: ['jmdict'] });

        unmount();
        renderRoute('/setup', api);
        expect(
            await screen.findByRole('checkbox', { name: 'Download JMdict (English)' })
        ).not.toBeChecked();
    });

    it('keeps the other choices when one could not be saved', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const first = Promise.withResolvers<void>();
        const set = vi
            .fn<typeof stub.settings.set>(stub.settings.set)
            .mockImplementationOnce(() => first.promise);
        renderRoute('/setup', createApiStub({ settings: { ...stub.settings, set } }));

        const jmdict = await screen.findByRole('checkbox', { name: 'Download JMdict (English)' });
        const jiten = screen.getByRole('checkbox', { name: 'Download Jiten global list' });
        await user.click(jmdict);
        await user.click(jiten);
        first.reject(new ORPCError('storage.failed'));

        await expect.poll(() => jmdict.getAttribute('aria-checked')).toBe('true');
        expect(jiten).not.toBeChecked();
        await expect
            .poll(async () => stub.settings.get(undefined, {}))
            .toMatchObject({ skippedReferenceData: ['jiten'] });
    });

    it('shows what is stored after two writes of one item failed', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const first = Promise.withResolvers<void>();
        const set = vi
            .fn<typeof stub.settings.set>(() => Promise.reject(new ORPCError('storage.failed')))
            .mockImplementationOnce(() => first.promise);
        renderRoute('/setup', createApiStub({ settings: { ...stub.settings, set } }));

        const jmdict = await screen.findByRole('checkbox', { name: 'Download JMdict (English)' });
        await user.click(jmdict);
        await user.click(jmdict);
        first.reject(new ORPCError('storage.failed'));

        await expect.poll(() => set.mock.calls.length).toBe(2);
        await expect.poll(() => screen.queryAllByText(/storage\.failed/).length).toBeGreaterThan(1);
        expect(jmdict).toBeChecked();
    });

    it('says that it reads the Manifest, and why it uses its own copy', async () => {
        const answer = Promise.withResolvers<ManifestInfo>();
        renderRoute('/setup', createApiStub({ manifest: { get: () => answer.promise } }));

        expect(await screen.findByText('Reading the Manifest')).toBeVisible();

        answer.resolve({ ...manifestInfo, items: [], problem: 'manifest.unreachable' });
        expect(await screen.findByText(/could not read the Manifest/)).toBeVisible();
        expect(screen.queryByText(/lists no Reference data/)).not.toBeInTheDocument();
    });

    it('puts a choice back that could not be saved', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        renderRoute(
            '/setup',
            createApiStub({
                settings: {
                    ...stub.settings,
                    set: () => Promise.reject(new ORPCError('storage.failed'))
                }
            })
        );

        const jmdict = await screen.findByRole('checkbox', { name: 'Download JMdict (English)' });
        await user.click(jmdict);

        expect(await screen.findByText(/storage\.failed/)).toBeInTheDocument();
        await expect.poll(() => jmdict.getAttribute('aria-checked')).toBe('true');
    });

    it('takes another Manifest only by https and after a warning, and goes back', async () => {
        const user = userEvent.setup();
        const stub = createApiStub();
        const api = createApiStub({
            settings: stub.settings,
            manifest: {
                get: async () => {
                    const { manifestUrl } = await stub.settings.get(undefined, {});

                    return {
                        ...manifestInfo,
                        url: manifestUrl ?? manifestInfo.url,
                        own: manifestUrl === null
                    };
                }
            }
        });
        renderRoute('/setup', api);

        await user.click(await screen.findByRole('button', { name: 'Use another Manifest' }));
        const input = await screen.findByRole('textbox', { name: 'Address' });
        await user.type(input, 'example.org/m.json{Enter}');
        expect(await screen.findByText(/Enter an address that starts/)).toBeVisible();

        await user.clear(input);
        await user.type(input, `${address}{Enter}`);
        const warning = await screen.findByRole('alertdialog', {
            name: 'Use a Manifest from manifests.example.org?'
        });
        await expect(api.settings.get(undefined, {})).resolves.toMatchObject({ manifestUrl: null });
        await user.click(within(warning).getByRole('button', { name: 'Use this Manifest' }));
        expect(await screen.findByText(address)).toBeVisible();

        await user.click(await screen.findByRole('button', { name: /Reset to Michigo/ }));
        expect(await screen.findByText(manifestInfo.url)).toBeVisible();
        expect(screen.getByRole('button', { name: 'Use another Manifest' })).toHaveFocus();
        expect(await screen.findByText('Michigo reads its own Manifest again')).toBeInTheDocument();
    });
});

describe('a new Tokenizer dictionary build', () => {
    it('downloads before the app opens, and then shows the page that was asked for', async () => {
        const { api, send } = controlled({ state: 'downloading', ...progress, update: true });
        renderRoute('/words', api);

        expect(
            await screen.findByRole('heading', { name: 'Downloading a new Tokenizer dictionary' })
        ).toBeVisible();
        expect(screen.getByText('161 of 384 MB')).toBeVisible();

        send({ state: 'ready' });
        expect(await screen.findByRole('heading', { name: 'Word Bank', level: 1 })).toBeVisible();
    });

    it('offers a retry after a failure', async () => {
        const user = userEvent.setup();
        const failed = { state: 'failed', code: 'download.noConnection', ...progress } as const;
        const { api, retry } = controlled({ ...failed, update: true });
        renderRoute('/', api);

        await user.click(await screen.findByRole('button', { name: 'Retry' }));

        expect(retry).toHaveBeenCalledOnce();
    });
});
