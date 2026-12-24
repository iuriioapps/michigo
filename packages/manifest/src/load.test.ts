import type { Manifest, ManifestEntry } from '@michigo/core/schemas';
import { describe, expect, it } from 'vitest';

import { loadManifest } from './load';
import { captureLog, closedAddress, serve } from './test/server';

const entry: ManifestEntry = {
    id: 'jmdict-english',
    kind: 'dictionary',
    schema: 'yomitan-zip',
    title: 'JMdict (English)',
    version: '2026-12-01',
    urls: ['https://example.com/reference-data-2026-12-01/JMdict_english.zip'],
    size: 15_700_000,
    sha256: 'a'.repeat(64),
    license: 'CC BY-SA 4.0',
    credit: 'EDRDG'
};
const { size: _size, sha256: _sha256, ...unpinned } = entry;
const builtIn: Manifest = { schemaVersion: 1, entries: [{ ...entry, version: 'built-in' }] };

async function load(body: string, status = 200) {
    const log = captureLog();
    const url = await serve((_request, response) => {
        response.writeHead(status).end(body);
    });

    return { log, loaded: await loadManifest({ url, builtIn, fetch, log }) };
}

describe('loadManifest', () => {
    it('refuses an https address that leads to http', async () => {
        const response = Response.json({ schemaVersion: 1, entries: [entry] });
        Object.defineProperty(response, 'url', { value: 'http://example.org/m.json' });
        await expect(
            loadManifest({
                url: 'https://example.org/m.json',
                builtIn,
                fetch: async () => response,
                log: captureLog()
            })
        ).resolves.toEqual({ manifest: builtIn, problem: 'manifest.invalid' });
    });

    it('reads pinned and unpinned entries, and drops fields it does not know', async () => {
        const live = { ...unpinned, id: 'jiten', kind: 'frequency' as const };
        const { loaded, log } = await load(
            JSON.stringify({ schemaVersion: 1, note: 'x', entries: [entry, { ...live, extra: 1 }] })
        );

        expect(loaded).toEqual({ manifest: { schemaVersion: 1, entries: [entry, live] } });
        expect(log.lines).toMatchObject([{ level: 'info', event: 'manifest.load.end' }]);
    });

    it('skips an entry in a format it does not know, and keeps the others', async () => {
        const { loaded, log } = await load(
            JSON.stringify({
                schemaVersion: 1,
                entries: [
                    { ...entry, id: 'later', schema: 'later-zip', urls: 'later' },
                    { ...entry, id: 'voices', kind: 'voice' },
                    entry
                ]
            })
        );

        expect(loaded).toEqual({ manifest: { schemaVersion: 1, entries: [entry] } });
        expect(log.lines).toMatchObject([{ fields: { entries: 1, skipped: 2 } }]);
    });

    it.each([
        ['manifest.newer', [{ ...entry, schema: 'later-zip' }]],
        ['manifest.invalid', []]
    ])('keeps the built-in copy when no entry is left: %s', async (problem, entries) => {
        const { loaded } = await load(JSON.stringify({ schemaVersion: 1, entries }));

        expect(loaded).toEqual({ manifest: builtIn, problem });
    });

    it.each([
        ['no entries', {}],
        ['entries in another form', { entries: { jmdict: entry } }]
    ])('keeps the built-in copy for a newer schemaVersion with %s', async (_case, rest) => {
        const { loaded } = await load(JSON.stringify({ schemaVersion: 2, ...rest }));

        expect(loaded).toEqual({ manifest: builtIn, problem: 'manifest.newer' });
    });

    it.each([
        ['no JSON', '<html>'],
        ['null', 'null'],
        ['no schemaVersion', JSON.stringify({ entries: [] })],
        ['schemaVersion 0', JSON.stringify({ schemaVersion: 0, entries: [] })],
        ['more than 1 MB', ' '.repeat(1024 * 1024 + 1)],
        ...(
            [
                ['an http address', { ...entry, urls: ['http://example.com/a.zip'] }],
                ['a file address', { ...entry, urls: ['file:///etc/passwd'] }],
                ['no address', { ...entry, urls: [] }],
                ['an id that is a path', { ...entry, id: '../../michigo' }],
                ['no kind', { ...entry, kind: undefined }],
                ['a size over 4 GB', { ...entry, size: 5 * 1024 ** 3 }],
                ['a hash in another form', { ...entry, sha256: 'A'.repeat(64) }],
                ['a hash without a size', { ...unpinned, sha256: entry.sha256 }],
                ['no credit', { ...entry, credit: ' ' }],
                ['an unpinned Tokenizer dictionary', { ...unpinned, kind: 'tokenizer' }]
            ] as const
        ).map(([name, bad]): [string, string] => [
            name,
            JSON.stringify({ schemaVersion: 1, entries: [bad] })
        ]),
        ['two entries with one id', JSON.stringify({ schemaVersion: 1, entries: [entry, entry] })]
    ])('refuses a file with %s', async (_name, body) => {
        const { loaded } = await load(body);

        expect(loaded).toEqual({ manifest: builtIn, problem: 'manifest.invalid' });
    });

    it('falls back on an HTTP error, and logs no part of the address', async () => {
        const log = captureLog();
        const url = await serve((_request, response) => {
            response.writeHead(404).end('gone');
        });

        const loaded = await loadManifest({ url: `${url}/m.json?key=s3cret`, builtIn, fetch, log });

        expect(loaded).toEqual({ manifest: builtIn, problem: 'manifest.unreachable' });
        expect(log.lines).toMatchObject([
            { event: 'manifest.load.failed', fields: { code: 'manifest.unreachable', status: 404 } }
        ]);
        expect(JSON.stringify(log.lines)).not.toMatch(/s3cret|127\.0\.0\.1/);
    });

    it('falls back when the host sends a start and then nothing', async () => {
        const url = await serve((_request, response) => {
            response.writeHead(200).write('{"schemaVersion":');
        });

        const loaded = await loadManifest({
            url,
            builtIn,
            fetch,
            log: captureLog(),
            timeoutMs: 100
        });

        expect(loaded.problem).toBe('manifest.unreachable');
    });

    it('falls back when nothing listens', async () => {
        const loaded = await loadManifest({
            url: await closedAddress(),
            builtIn,
            fetch,
            log: captureLog()
        });

        expect(loaded.problem).toBe('manifest.unreachable');
    });
});
