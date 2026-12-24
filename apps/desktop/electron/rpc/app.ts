import { release } from 'node:os';
import process from 'node:process';

import { ankiModule } from '@michigo/anki';
import { audioModule } from '@michigo/audio';
import { describeRuntime } from '@michigo/core';
import { grammarModule } from '@michigo/grammar';
import { manifestModule } from '@michigo/manifest';
import { pitchModule } from '@michigo/pitch';
import { referenceModule } from '@michigo/reference';
import { sourceModule } from '@michigo/source';
import { storageModule } from '@michigo/storage';
import { tokenizerModule } from '@michigo/tokenizer';
import { vocabModule } from '@michigo/vocab';
import { EventPublisher } from '@orpc/server';
import { clipboard, app as electronApp } from 'electron';

import { formatDiagnostics } from '../diagnostics';
import { os } from './base';

const DIAGNOSTIC_LINES = 200;

export interface MainErrors {
    /** Sends `code` to every page that listens, or keeps it until one does. */
    report(code: string): void;
    /** Yields the kept code, if any, and then every code reported after it. */
    subscribe(signal?: AbortSignal): AsyncGenerator<string>;
}

export function createMainErrors(): MainErrors {
    const publisher = new EventPublisher<{ error: string }>();
    // Only the last one: the page shows one error at a time.
    let kept: string | undefined;

    return {
        report(code) {
            if (publisher.size === 0) {
                kept = code;
            } else {
                publisher.publish('error', code);
            }
        },
        async *subscribe(signal) {
            // Subscribed before the kept code is handed out, so no code falls between.
            const codes = publisher.subscribe('error', { signal });

            try {
                if (kept !== undefined) {
                    const code = kept;

                    kept = undefined;
                    yield code;
                }
                yield* codes;
            } finally {
                // A page that leaves stops listening, so the next code is kept again.
                await codes.return(undefined);
            }
        }
    };
}

export const app = {
    info: os.app.info.handler(() =>
        describeRuntime({
            app: electronApp.getName(),
            version: electronApp.getVersion(),
            modules: [
                storageModule,
                tokenizerModule,
                sourceModule,
                grammarModule,
                referenceModule,
                pitchModule,
                vocabModule,
                ankiModule,
                audioModule,
                manifestModule
            ],
            electron: process.versions.electron
        })
    ),
    errors: os.app.errors.handler(({ context, signal }) => context.mainErrors.subscribe(signal)),
    startup: os.app.startup.handler(({ context, signal }) => context.startup.subscribe(signal)),
    retryStartup: os.app.retryStartup.handler(({ context }) => {
        context.startup.retry();
    }),
    // Main writes the clipboard, so the page needs no permission for it.
    copyDiagnostics: os.app.copyDiagnostics.handler(async ({ context }) => {
        // The versions still help when the log cannot be read.
        const log = await context.logTail(DIAGNOSTIC_LINES).then(
            lines => ({ lines }),
            (error: unknown) => ({
                failed: error instanceof Error && 'code' in error ? String(error.code) : 'unknown'
            })
        );

        await clipboard.writeText(
            formatDiagnostics({
                version: electronApp.getVersion(),
                system: `${process.platform}-${process.arch} ${release()}`,
                electron: process.versions.electron,
                // shortcut: no dictionary can be installed yet, until #140 and #162 report the build.
                tokenizerBuild: undefined,
                log
            })
        );
    }),
    // Closing the window alone leaves a macOS app running with no window.
    quit: os.app.quit.handler(() => {
        electronApp.quit();
    })
};
