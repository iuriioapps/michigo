import { MichigoError } from '@michigo/core';
import { PIPELINE_VERSION, readSourceFile } from '@michigo/source';

import { addSource, refreshSource } from '../add-source';
import { type RpcContext, os } from './base';

/** The refreshes that a page can stop, by the id it gave them. */
const runs = new Map<string, AbortController>();

/** A message of an unexpected error can hold text of the learner, so only a code goes on. */
function warn({ log, actionId }: RpcContext, error: unknown): string {
    const code = error instanceof MichigoError ? error.message : 'source.readAgain.failed';

    log.main.warn('source', 'source.readAgain.failed', { actionId, code });

    return code;
}

export const sources = {
    list: os.sources.list.handler(({ context, input }) =>
        context.stores(context.actionId).sources.list(input.projectId)
    ),
    read: os.sources.read.handler(({ context, input }) =>
        context.stores(context.actionId).sources.read(input.id)
    ),
    refresh: os.sources.refresh.handler(async function* ({ context, input, signal }) {
        const { run, ...of } = input;
        const stopped = new AbortController();
        const started = performance.now();
        let total = 0;
        let done = 0;
        let failed = 0;
        let failure: unknown;

        runs.set(run, stopped);
        try {
            const ids = await context
                .stores(context.actionId)
                .sources.outdated({ ...of, pipelineVersion: PIPELINE_VERSION });

            total = ids.length;
            if (total > 0) {
                yield { done, total };
            }
            for (const id of ids) {
                if (signal?.aborted === true || stopped.signal.aborted) {
                    return;
                }
                let code: string | undefined;

                try {
                    await refreshSource(context, id);
                } catch (error) {
                    failed += 1;
                    code = warn(context, error);
                }
                done += 1;
                yield { id, done, total, code };
            }
        } catch (error) {
            failure = error;
            throw error;
        } finally {
            runs.delete(run);
            const fields = {
                actionId: context.actionId,
                done,
                failed,
                total,
                durationMs: Math.round(performance.now() - started)
            };

            if (failure !== undefined) {
                context.log.main.error('source', 'source.refresh.failed', fields, failure);
            } else if (total > 0) {
                context.log.main.info(
                    'source',
                    done < total ? 'source.refresh.canceled' : 'source.refresh.done',
                    fields
                );
            }
        }
    }),
    stopRefresh: os.sources.stopRefresh.handler(({ input }) => {
        runs.get(input.run)?.abort();
    }),
    create: os.sources.create.handler(async ({ context, input: { text, ...source } }) =>
        addSource(context, { ...source, input: { content: text } })
    ),
    addFile: os.sources.addFile.handler(async ({ context, input: { path, ...place } }) =>
        addSource(context, { ...place, ...(await readSourceFile(path)) })
    ),
    rename: os.sources.rename.handler(({ context, input }) =>
        context.stores(context.actionId).sources.rename(input)
    ),
    move: os.sources.move.handler(({ context, input }) =>
        context.stores(context.actionId).sources.move(input)
    ),
    moveToProject: os.sources.moveToProject.handler(({ context, input }) =>
        context.stores(context.actionId).sources.moveToProject(input)
    ),
    delete: os.sources.delete.handler(({ context, input }) =>
        context.stores(context.actionId).sources.delete(input)
    ),
    untouchedWords: os.sources.untouchedWords.handler(({ context, input }) =>
        context.stores(context.actionId).sources.untouchedWords(input.id)
    )
};
