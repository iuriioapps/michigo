import { describe, expect, it } from 'vitest';

import { developmentBuild, developmentManifest } from './development';
import { captureLogs } from './test/logs';

const archive = { size: 5, unpackedSize: 9, sha256: 'a'.repeat(64) };

describe('developmentBuild', () => {
    it('reads the archive from the environment, and nothing without it', async () => {
        const value = JSON.stringify({ url: 'http://127.0.0.1:8080/a', ...archive });
        const build = developmentBuild({ MICHIGO_TOKENIZER_ARCHIVE: value });

        expect(build?.build.archive).toEqual(archive);
        await expect(
            build?.urls(archive, captureLogs().main, new AbortController().signal)
        ).resolves.toEqual(['http://127.0.0.1:8080/a']);
        expect(developmentBuild({})).toBeUndefined();
        expect(developmentManifest({})).toEqual({});
    });
});
