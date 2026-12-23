import { type Logger, MichigoError } from '@michigo/core';
import {
    MANIFEST_SCHEMA_VERSION,
    type Manifest,
    ManifestEntrySchema,
    ManifestSchema
} from '@michigo/core/schemas';
import { z } from 'zod';

/** The app passes Electron's `net.fetch`, which follows the system proxy. */
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Why the built-in copy is in use. `manifest.newer` asks the learner to update Michigo. */
export type ManifestProblem = 'manifest.unreachable' | 'manifest.invalid' | 'manifest.newer';

export interface LoadManifestOptions {
    /** The caller has checked that it is `https`. Electron's `net.fetch` also reads `file:`. */
    readonly url: string;
    /** Michigo's own Manifest from build time. */
    readonly builtIn: Manifest;
    readonly fetch: Fetch;
    readonly log: Logger;
    readonly timeoutMs?: number | undefined;
    /** An abort gives the built-in copy at once. */
    readonly signal?: AbortSignal;
}

export interface LoadedManifest {
    readonly manifest: Manifest;
    /** Set when `manifest` is the built-in copy. */
    readonly problem?: ManifestProblem;
}

const MAX_BYTES = 1024 * 1024;

/** A later Michigo can add a format. This one skips such an entry, so the others still get their new addresses. */
function isUnknownFormat(entry: unknown): boolean {
    const { kind, schema } = ManifestEntrySchema.shape;

    return (
        z.object({ kind: z.string(), schema: z.string() }).safeParse(entry).success &&
        !z.object({ kind, schema }).safeParse(entry).success
    );
}

/** Fetches the Manifest. It never fails: the built-in copy stands in. */
export async function loadManifest({
    url,
    builtIn,
    fetch,
    log,
    timeoutMs = 10_000,
    signal
}: LoadManifestOptions): Promise<LoadedManifest> {
    const start = performance.now();
    let status: number | undefined;
    // Never the address: a learner's own can hold a key.
    const fallback = (problem: ManifestProblem, error: unknown): LoadedManifest => {
        const durationMs = Math.round(performance.now() - start);
        log.warn('manifest', 'manifest.load.failed', { code: problem, status, durationMs }, error);

        return { manifest: builtIn, problem };
    };

    let text;
    try {
        const response = await fetch(url, {
            // The timeout covers the body too.
            signal: AbortSignal.any([
                AbortSignal.timeout(timeoutMs),
                ...(signal === undefined ? [] : [signal])
            ]),
            cache: 'no-cache'
        });
        ({ status } = response);
        if (url.startsWith('https:') && response.url.startsWith('http:')) {
            await response.body?.cancel();
            throw new MichigoError('manifest.insecure');
        }
        text = await readText(response);
    } catch (error) {
        return fallback(
            error instanceof MichigoError ? 'manifest.invalid' : 'manifest.unreachable',
            error
        );
    }

    try {
        const json: unknown = JSON.parse(text);
        // Read alone first: nothing else in a newer file has to match this schema.
        const { schemaVersion } = z.object({ schemaVersion: z.int() }).parse(json);

        if (schemaVersion > MANIFEST_SCHEMA_VERSION) {
            return fallback('manifest.newer', undefined);
        }
        const { entries } = z.object({ entries: z.array(z.unknown()) }).parse(json);
        const known = entries.filter(entry => !isUnknownFormat(entry));
        if (known.length === 0) {
            // An empty Manifest would leave the learner with no download and no reason.
            return fallback(entries.length > 0 ? 'manifest.newer' : 'manifest.invalid', undefined);
        }
        const manifest = ManifestSchema.parse({ schemaVersion, entries: known });
        log.info('manifest', 'manifest.load.end', {
            entries: manifest.entries.length,
            skipped: entries.length - manifest.entries.length,
            durationMs: Math.round(performance.now() - start)
        });

        return { manifest };
    } catch (error) {
        return fallback('manifest.invalid', error);
    }
}

async function readText(response: Response): Promise<string> {
    if (!response.ok || response.body === null) {
        await response.body?.cancel();
        throw new Error('the host has no Manifest');
    }
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = '';

    for await (const chunk of response.body) {
        bytes += chunk.byteLength;
        if (bytes > MAX_BYTES) {
            throw new MichigoError('manifest.tooLarge');
        }
        text += decoder.decode(chunk, { stream: true });
    }

    return text + decoder.decode();
}
