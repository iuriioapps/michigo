import type { Logger } from '@michigo/core';
import { ManifestSchema } from '@michigo/core/schemas';
import { type Fetch, loadManifest } from '@michigo/manifest';
import { TOKENIZER_BUILD, type TokenizerArchive } from '@michigo/tokenizer';
import { z } from 'zod';

import builtInManifest from '../../../manifest.json';
import type { TokenizerSetupOptions } from './tokenizer-setup';

const MANIFEST_URL = 'https://raw.githubusercontent.com/iuriioapps/michigo/main/manifest.json';

/** Where the Manifest has the archive now, and then the addresses that came with the app. */
export async function archiveUrls(
    archive: TokenizerArchive,
    fetch: Fetch,
    log: Logger,
    signal?: AbortSignal
): Promise<readonly string[]> {
    const builtIn = ManifestSchema.parse(builtInManifest);
    const { manifest } = await loadManifest({ url: MANIFEST_URL, builtIn, fetch, log, signal });
    const entries = [...manifest.entries, ...builtIn.entries];

    return [
        ...new Set(
            entries.filter(entry => entry.sha256 === archive.sha256).flatMap(entry => entry.urls)
        )
    ];
}

const DevelopmentArchiveSchema = z.object({
    url: z.url(),
    size: z.int().positive(),
    unpackedSize: z.int().positive(),
    sha256: z.string()
});

/**
 * Another archive for a development build, which the end-to-end tests serve from this computer.
 * A packaged app never asks for it: only its own hash decides what it installs.
 */
export function developmentBuild(
    env: NodeJS.ProcessEnv
): Pick<TokenizerSetupOptions, 'build' | 'urls'> | undefined {
    const value = env['MICHIGO_TOKENIZER_ARCHIVE'];
    if (value === undefined) {
        return undefined;
    }
    const { url, ...archive } = DevelopmentArchiveSchema.parse(JSON.parse(value));

    return { build: { name: TOKENIZER_BUILD.name, archive }, urls: async () => [url] };
}
