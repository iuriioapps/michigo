import type { Logger } from '@michigo/core';
import { type Manifest, type ManifestInfo, ManifestSchema } from '@michigo/core/schemas';
import { type Fetch, type LoadedManifest, loadManifest } from '@michigo/manifest';
import type { TokenizerArchive } from '@michigo/tokenizer';

import builtInManifest from '../../../manifest.json';

const OWN_URL = 'https://raw.githubusercontent.com/iuriioapps/michigo/main/manifest.json';

const OTHER_MAX_URLS = 3;

export interface ManifestSourceOptions {
    /** The address that the learner chose, or null for Michigo's own. */
    readonly savedUrl: () => Promise<string | null>;
    readonly fetch: Fetch;
    readonly ownUrl?: string;
    readonly builtIn?: Manifest;
    /** How long the download of the Tokenizer dictionary waits for another Manifest. */
    readonly otherTimeoutMs?: number;
}

export interface ManifestSource {
    /** What the Manifest offers. The last good answer counts until the address changes. */
    readonly info: (log: Logger) => Promise<ManifestInfo>;
    /** Where Michigo's own Manifest has the archive now, the addresses that came with the app, and then a few of the chosen Manifest. */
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
    builtIn = ManifestSchema.parse(builtInManifest),
    otherTimeoutMs = 3000
}: ManifestSourceOptions): ManifestSource {
    let last: { readonly url: string; readonly loaded: LoadedManifest } | undefined;

    return {
        async info(log) {
            const saved = await savedUrl();
            const url = saved ?? ownUrl;
            const loaded =
                last?.url === url && last.loaded.problem === undefined
                    ? last.loaded
                    : await loadManifest({ url, builtIn, fetch, log });
            const { manifest, problem } = loaded;
            last = { url, loaded };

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
            const saved = await savedUrl().catch(() => null);
            const read = async (url: string, timeoutMs?: number) =>
                (await loadManifest({ url, builtIn, fetch, log, signal, timeoutMs })).manifest
                    .entries;
            const [own, other] = await Promise.all([
                read(ownUrl),
                saved === null ? [] : read(saved, otherTimeoutMs)
            ]);
            const urls = (entries: Manifest['entries']) =>
                entries
                    .filter(entry => entry.sha256 === archive.sha256)
                    .flatMap(entry => entry.urls);

            // Another Manifest comes last and with few addresses, so it can help when Michigo's hosts
            // are gone, and holds up the download that Michigo needs for a moment at most.
            return [
                ...new Set([
                    ...urls(own),
                    ...urls(builtIn.entries),
                    ...urls(other).slice(0, OTHER_MAX_URLS)
                ])
            ];
        }
    };
}
