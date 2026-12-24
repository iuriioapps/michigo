import { MichigoError } from '@michigo/core';

import { addSource } from '../add-source';
import { os } from './base';

/** The run that a page can cancel, by the id the page gave it. */
let running: { readonly id: string; readonly canceled: AbortController } | undefined;

/** Only an unexpected error comes with its message: the code of any other says it all. */
const causeOf = (error: unknown) => (error instanceof MichigoError ? undefined : error);
const codeOf = (error: unknown) =>
    error instanceof MichigoError ? error.message : 'import.failed';

export const imports = {
    plan: os.imports.plan.handler(async function* ({ context, input, signal }) {
        const { actionId } = context;
        const { sources } = context.stores(actionId);

        try {
            for await (const step of context.batch.plan(input.paths, signal)) {
                yield step.kind === 'progress'
                    ? step
                    : {
                          ...step,
                          imported: await sources.imported({
                              projectId: input.projectId,
                              files: step.plan.files
                          })
                      };
            }
        } catch (error) {
            if (signal?.aborted !== true) {
                const code = codeOf(error);
                context.log.main.error(
                    'import',
                    'import.plan.failed',
                    { actionId, code },
                    causeOf(error)
                );
            }
            throw error;
        }
    }),
    run: os.imports.run.handler(async function* ({ context, input, signal }) {
        const { id, projectId, groupId, paths, files } = input;
        const { actionId } = context;
        const { groups, snapshots } = context.stores(actionId);
        const log = context.log.main;

        // The page runs one at a time, and a page that was loaded again must wait for the old one.
        if (running !== undefined) {
            throw new MichigoError('import.running');
        }
        const canceled = new AbortController();
        const stop = AbortSignal.any([canceled.signal, ...(signal === undefined ? [] : [signal])]);
        const started = performance.now();
        const counts = { imported: 0, failed: 0 };
        /** The groups of this run, which go again when no file of them is saved. */
        const empty = new Set<string>();
        let event: 'done' | 'canceled' | 'failed' = 'canceled';
        let failure: unknown;

        running = { id, canceled };
        try {
            await snapshots.create('import');
            const ids = new Map(
                (await groups.list(projectId)).map(({ name, id: of }) => [name, of])
            );
            const groupOf = async (name: string | undefined) => {
                if (groupId !== undefined || name === undefined) {
                    return groupId;
                }
                const known = ids.get(name);

                if (known !== undefined) {
                    return known;
                }
                const { id: created } = await groups.create({ projectId, name });
                ids.set(name, created);
                empty.add(created);

                return created;
            };

            for await (const file of context.batch.read(paths, files, stop)) {
                if (stop.aborted) {
                    return;
                }
                let code: string | undefined;

                try {
                    if ('code' in file) {
                        throw new MichigoError(file.code);
                    }
                    const { title, input: content, group } = file;
                    const target = await groupOf(group);

                    await addSource(context, {
                        projectId,
                        groupId: target,
                        title,
                        input: content
                    });
                    empty.delete(target ?? '');
                    counts.imported += 1;
                } catch (error) {
                    counts.failed += 1;
                    code = codeOf(error);
                    log.warn('import', 'import.file.failed', { actionId, code }, causeOf(error));
                }
                yield { id: file.id, code };
            }
            event = 'done';
        } catch (error) {
            // A cancel ends a read that hangs, and that is no failure.
            if (!stop.aborted) {
                event = 'failed';
                failure = error;
                throw error;
            }
        } finally {
            running = undefined;
            for (const group of empty) {
                await groups.delete(group).catch(() => undefined);
            }
            log[event === 'failed' ? 'error' : 'info'](
                'import',
                `import.${event}`,
                { actionId, ...counts, durationMs: Math.round(performance.now() - started) },
                failure
            );
        }
    }),
    cancel: os.imports.cancel.handler(({ input }) => {
        if (running?.id === input.id) {
            running.canceled.abort();
        }
    })
};
