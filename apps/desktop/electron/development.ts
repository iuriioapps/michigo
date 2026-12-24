import { TOKENIZER_BUILD } from '@michigo/tokenizer';
import { z } from 'zod';

import type { TokenizerSetupOptions } from './tokenizer-setup';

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

/** An own Manifest for a development build, so the end-to-end tests ask no host on the internet. */
export function developmentManifest(env: NodeJS.ProcessEnv): { ownUrl?: string } {
    const ownUrl = env['MICHIGO_MANIFEST_URL'];

    return ownUrl === undefined ? {} : { ownUrl };
}
