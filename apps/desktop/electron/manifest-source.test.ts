import { type Manifest, ManifestSchema } from '@michigo/core/schemas';
import { TOKENIZER_BUILD } from '@michigo/tokenizer';
import { describe, expect, it, vi } from 'vitest';

import builtInManifest from '../../../manifest.json';
import { createManifestSource } from './manifest-source';
import { captureLogs } from './test/logs';

const log = captureLogs().main;
const archive = { size: 5, unpackedSize: 9, sha256: 'a'.repeat(64) };
const ownUrl = 'https://michigo.example/manifest.json';

const entry = (
    id: string,
    changes: Partial<Manifest['entries'][number]> = {}
): Manifest['entries'][number] => ({
    id,
    kind: 'tokenizer',
    schema: 'lindera-tar-zst',
    title: id,
    version: '1',
    urls: [`https://example.org/${id}`],
    size: 5,
    sha256: archive.sha256,
    license: 'BSD',
    credit: 'NINJAL',
    ...changes
});

const pitch = entry('pitch', {
    kind: 'pitch',
    schema: 'michigo-pitch-tsv',
    sha256: 'c'.repeat(64)
});

function setup(saved: () => Promise<string | null>, ...entries: Manifest['entries']) {
    const fetch = vi.fn<(url: string) => Promise<Response>>(async () =>
        Response.json({ schemaVersion: 1, entries })
    );
    const source = createManifestSource({
        savedUrl: saved,
        fetch,
        ownUrl,
        builtIn: { schemaVersion: 1, entries: [entry('built-in')] }
    });

    return { ...source, fetch };
}

describe('the Manifest of Michigo', () => {
    it('has the dictionary that the app accepts', () => {
        const { entries } = ManifestSchema.parse(builtInManifest);
        const { name, archive: published } = TOKENIZER_BUILD;

        expect(entries.filter(({ kind }) => kind === 'tokenizer')).toEqual([
            expect.objectContaining({
                version: name,
                size: published.size,
                sha256: published.sha256,
                urls: [expect.stringContaining(`/tokenizer-${name}/${name}.tar.zst`)]
            })
        ]);
    });
});

describe('archiveUrls', () => {
    it('takes only the addresses of the archive that the app knows, its own last', async () => {
        const { archiveUrls } = setup(
            async () => null,
            entry('ours'),
            entry('other', { sha256: 'b'.repeat(64) })
        );

        await expect(archiveUrls(archive, log)).resolves.toEqual([
            'https://example.org/ours',
            'https://example.org/built-in'
        ]);
    });

    it('takes a few addresses of another Manifest, after all of its own', async () => {
        const other = 'https://other.example/m.json';
        const { archiveUrls, fetch } = setup(async () => other);
        const urls = Array.from({ length: 10 }, (_, at) => `https://slow.example/${String(at)}`);
        fetch.mockImplementation(async url =>
            Response.json({
                schemaVersion: 1,
                entries: [url === other ? entry('other', { urls }) : entry('ours')]
            })
        );

        await expect(archiveUrls(archive, log)).resolves.toEqual([
            'https://example.org/ours',
            'https://example.org/built-in',
            ...urls.slice(0, 3)
        ]);
    });

    it('does not wait for another Manifest that never answers', async () => {
        const source = createManifestSource({
            savedUrl: async () => 'https://other.example/m.json',
            ownUrl,
            otherTimeoutMs: 20,
            builtIn: { schemaVersion: 1, entries: [entry('built-in')] },
            fetch: (url, init) =>
                url === ownUrl
                    ? Promise.resolve(Response.json({ schemaVersion: 1, entries: [entry('ours')] }))
                    : new Promise((_resolve, reject) => {
                          init?.signal?.addEventListener('abort', () => {
                              reject(new Error('aborted'));
                          });
                      })
        });

        await expect(source.archiveUrls(archive, log)).resolves.toEqual([
            'https://example.org/ours',
            'https://example.org/built-in'
        ]);
    });

    it('asks the own Manifest while the saved address cannot be read', async () => {
        const { archiveUrls, fetch } = setup(async () => {
            throw new Error('in use');
        }, entry('ours'));

        await archiveUrls(archive, log);

        expect(fetch).toHaveBeenCalledWith(ownUrl, expect.anything());
    });
});

describe('info', () => {
    it('lists everything but the Tokenizer dictionary, and asks once for one address', async () => {
        let saved: string | null = null;
        const { info, fetch } = setup(async () => saved, entry('ours'), pitch);

        await expect(info(log)).resolves.toEqual({
            url: ownUrl,
            own: true,
            problem: undefined,
            items: [
                {
                    id: 'pitch',
                    kind: 'pitch',
                    title: 'pitch',
                    size: 5,
                    license: 'BSD',
                    credit: 'NINJAL'
                }
            ]
        });
        await info(log);
        expect(fetch).toHaveBeenCalledOnce();

        saved = 'https://other.example/m.json';
        await expect(info(log)).resolves.toMatchObject({ url: saved, own: false });
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('names the problem, and tries again on the next call', async () => {
        const { info, fetch } = setup(async () => null, pitch);
        fetch.mockRejectedValueOnce(new Error('offline'));

        await expect(info(log)).resolves.toMatchObject({
            problem: 'manifest.unreachable',
            items: []
        });
        await expect(info(log)).resolves.toMatchObject({ items: [{ id: 'pitch' }] });
    });
});
