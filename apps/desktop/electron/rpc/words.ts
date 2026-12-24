import { rename, rm, writeFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';

import { MichigoError, type SourceWord } from '@michigo/core';
import { type TextPart, kanaOf } from '@michigo/core/schemas';
import { partOfSpeechOf } from '@michigo/vocab';
import { BrowserWindow, type SaveDialogOptions, dialog } from 'electron';

import { readWords } from '../add-source';
import { os } from './base';

/** Common words are in thousands of Sources, whose counts change with them. */
const WORDS_PER_CALL = 50;
/** The page draws each step. */
const STEP_MS = 100;

/** The actions that a page can stop, by the id it gave them. */
const runs = new Map<string, AbortController>();

/**
 * A name that every file system takes. 80 characters of Japanese fit in its 255 bytes. Windows reserves
 * some names, and a dot in front hides a file.
 */
const fileNameOf = (name: string) =>
    `${name
        .replaceAll(/[<>:"/\\|?*]|\p{Cc}/gu, '_')
        .replace(/^(?=\.|(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$))/i, '_')
        .slice(0, 80)
        .toWellFormed()}.csv`;

const partOf = (word: SourceWord): TextPart =>
    word.kind === 'lexeme'
        ? {
              kind: 'word',
              text: word.spelling,
              reading: kanaOf({ text: word.spelling, reading: word.spellingReading }),
              partOfSpeech: partOfSpeechOf(word.partOfSpeech)
          }
        : { kind: word.kind, text: word.text, reading: '' };

export const words = {
    get: os.words.get.handler(({ context, input }) =>
        context.stores(context.actionId).words.get(input.id)
    ),
    list: os.words.list.handler(({ context, input }) =>
        context.stores(context.actionId).words.list(input)
    ),
    count: os.words.count.handler(({ context }) => context.stores(context.actionId).words.count()),
    knownIn: os.words.knownIn.handler(({ context, input }) =>
        context.stores(context.actionId).words.knownIn(input.sourceId)
    ),
    setKnown: os.words.setKnown.handler(({ context, input }) =>
        context.stores(context.actionId).words.setKnown(input)
    ),
    edit: os.words.edit.handler(({ context, input }) =>
        context.stores(context.actionId).words.edit(input)
    ),
    make: os.words.make.handler(({ context, input }) =>
        context.stores(context.actionId).words.make(input)
    ),
    split: os.words.split.handler(async ({ context, input }) =>
        (await readWords(context, input.text)).map(partOf)
    ),
    // Main reads the text again, so the page says only which parts it means.
    add: os.words.add.handler(async ({ context, input }) => {
        const found = await readWords(context, input.text);
        const chosen = found.filter((_, at) => input.parts.includes(at));

        return context.stores(context.actionId).words.add(chosen);
    }),
    filterValues: os.words.filterValues.handler(({ context, input }) =>
        context.stores(context.actionId).words.filterValues(input)
    ),
    export: os.words.export.handler(async ({ context, input: { name, ...view } }) => {
        const { actionId } = context;
        const window = BrowserWindow.getFocusedWindow();
        const options: SaveDialogOptions = {
            defaultPath: fileNameOf(name),
            filters: [{ name: 'CSV', extensions: ['csv'] }],
            // Linux asks only when told to.
            properties: ['showOverwriteConfirmation']
        };
        const { canceled, filePath } = await (window === null
            ? dialog.showSaveDialog(options)
            : dialog.showSaveDialog(window, options));

        if (canceled || filePath === '') {
            return null;
        }
        const started = performance.now();
        const { csv, count } = await context.stores(actionId).words.exportCsv(view);

        // Beside the file and then in its place, so that a full disk keeps the file that was there.
        const partial = `${filePath}.partial`;

        try {
            await writeFile(partial, csv);
            await rename(partial, filePath);
        } catch (cause) {
            await rm(partial, { force: true }).catch(() => undefined);
            throw new MichigoError('words.export', { cause });
        }
        context.log.main.info('words', 'words.export.done', {
            actionId,
            count,
            durationMs: Math.round(performance.now() - started)
        });

        return { count };
    }),
    preview: os.words.preview.handler(({ context, input }) =>
        context.stores(context.actionId).words.select(input)
    ),
    change: os.words.change.handler(async function* ({ context, input, signal }) {
        const { run, kind, ids } = input;
        const { actionId } = context;
        const store = context.stores(actionId).words;
        const stopped = new AbortController();
        const stop = AbortSignal.any([stopped.signal, ...(signal === undefined ? [] : [signal])]);
        const started = performance.now();
        let shown = started;
        let total = 0;
        let done = 0;
        let failure: unknown;

        /** Whether the page has not heard of the action for a moment. */
        const isDue = () => {
            const now = performance.now();
            const due = now - shown >= STEP_MS;

            shown = due ? now : shown;

            return due;
        };

        runs.set(run, stopped);
        try {
            if (kind === 'delete') {
                // From here on the words are gone. Storage ends the work, whatever happens to this call.
                total = await store.delete(ids);
                yield { done, total };
                for (;;) {
                    const left = await store.deletedLeft();

                    // Another delete adds to what is left.
                    done = Math.max(done, total - left);
                    if (left === 0 || signal?.aborted === true) {
                        break;
                    }
                    yield { done, total };
                    await setTimeout(STEP_MS);
                }
            } else {
                total = ids.length;
                yield { done, total };
                while (done < total && !stop.aborted) {
                    const next = ids.slice(done, done + WORDS_PER_CALL);

                    await store.setKnown({ ids: next, known: kind === 'known' });
                    done += next.length;
                    if (isDue()) {
                        yield { done, total };
                    }
                }
            }
            yield { done, total };
        } catch (error) {
            failure = error;
            throw error;
        } finally {
            runs.delete(run);
            const fields = {
                actionId,
                kind,
                done,
                total,
                durationMs: Math.round(performance.now() - started)
            };

            if (failure === undefined) {
                context.log.main.info(
                    'words',
                    done < total && kind !== 'delete'
                        ? 'words.change.canceled'
                        : 'words.change.done',
                    fields
                );
            } else {
                context.log.main.error('words', 'words.change.failed', fields, failure);
            }
        }
    }),
    stopChange: os.words.stopChange.handler(({ input }) => {
        runs.get(input.run)?.abort();
    })
};
