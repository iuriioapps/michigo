import { describe, expect, it } from 'vitest';

import { captureLogs } from './test/logs';
import { archiveUrls, developmentBuild } from './tokenizer-source';

const archive = { size: 5, unpackedSize: 9, sha256: 'a'.repeat(64) };

const entry = (id: string, sha256: string) => ({
    id,
    kind: 'tokenizer',
    schema: 'lindera-tar-zst',
    title: 'UniDic',
    version: '1',
    urls: [`https://example.org/${id}`],
    size: 5,
    sha256,
    license: 'BSD',
    credit: 'NINJAL'
});

describe('archiveUrls', () => {
    it('takes the addresses of the archive with the hash of the app, and no other', async () => {
        const entries = [entry('ours', archive.sha256), entry('other', 'b'.repeat(64))];
        const fetch = async () => Response.json({ schemaVersion: 1, entries });

        await expect(archiveUrls(archive, fetch, captureLogs().main)).resolves.toEqual([
            'https://example.org/ours'
        ]);
    });
});

describe('developmentBuild', () => {
    it('reads the archive from the environment, and nothing without it', async () => {
        const value = JSON.stringify({ url: 'http://127.0.0.1:8080/a', ...archive });
        const build = developmentBuild({ MICHIGO_TOKENIZER_ARCHIVE: value });

        expect(build?.build.archive).toEqual(archive);
        await expect(
            build?.urls(archive, captureLogs().main, new AbortController().signal)
        ).resolves.toEqual(['http://127.0.0.1:8080/a']);
        expect(developmentBuild({})).toBeUndefined();
    });
});
