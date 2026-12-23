import type { Logger } from '@michigo/core';
import { type Manifest, type ManifestInfo, ManifestSchema } from '@michigo/core/schemas';
import { type Fetch, type LoadedManifest, loadManifest } from '@michigo/manifest';
import type { TokenizerArchive } from '@michigo/tokenizer';

import builtInManifest from '../../../manifest.json';

const OWN_URL = 'https://raw.githubusercontent.com/iuriioapps/michigo/main/manifest.json';

export interface ManifestSourceOptions {
    /** The address that the learner chose, or null for Michigo's own. */
    readonly savedUrl: () => Promise<string | null>;
    readonly fetch: Fetch;
    readonly ownUrl?: string;
    readonly builtIn?: Manifest;
}

export interface ManifestSource {
    /** What the Manifest offers. The last good answer counts until the address changes. */
    readonly info: (log: Logger) => Promise<ManifestInfo>;
    /** Where the Manifest has the archive now, and then the addresses that came with the app. */
    readonly archiveUrls: (
        archive: TokenizerArchive,
        log: Logger,
        signal?: AbortSignal
    ) => Promise<readonly string[]>;
}

export function createManifestSource({
    savedUrl,
    fetch,
    ownUrl = OWN_URL,
    builtIn = ManifestSchema.parse(builtInManifest)
}: ManifestSourceOptions): ManifestSource {
    let last: { readonly url: string; readonly loaded: LoadedManifest } | undefined;

    async function load(url: string, log: Logger, signal?: AbortSignal): Promise<LoadedManifest> {
        const loaded = await loadManifest({ url, builtIn, fetch, log, signal });
        last = { url, loaded };

        return loaded;
    }

    return {
        async info(log) {
            const saved = await savedUrl();
            const url = saved ?? ownUrl;
            const { manifest, problem } =
                last?.url === url && last.loaded.problem === undefined
                    ? last.loaded
                    : await load(url, log);

            return {
                url,
                own: saved === null,
                problem,
                items: manifest.entries.flatMap(({ id, kind, title, size, license, credit }) =>
                    // The Tokenizer dictionary is not a choice.
                    kind === 'tokenizer' ? [] : [{ id, kind, title, size, license, credit }]
                )
            };
        },
        async archiveUrls(archive, log, signal) {
            // Without the saved address, as while the database is in use, Michigo's own still works.
            const url = (await savedUrl().catch(() => null)) ?? ownUrl;
            const { manifest } = await load(url, log, signal);

            return [
                ...new Set(
                    [...manifest.entries, ...builtIn.entries]
                        .filter(entry => entry.sha256 === archive.sha256)
                        .flatMap(entry => entry.urls)
                )
            ];
        }
    };
}
