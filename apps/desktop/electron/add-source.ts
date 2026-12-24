import type { Source } from '@michigo/core/schemas';
import type { NewSource, SourceInput, SourceReading } from '@michigo/source';
import { PIPELINE_VERSION } from '@michigo/source';

import { readInTokenizer } from './read-source-words';
import type { RpcContext } from './rpc/base';

type Context = Pick<RpcContext, 'stores' | 'tokenizer' | 'actionId'>;

/**
 * Reads a Source and saves it. Main only passes it on: the tokenizer process reads the text, and the
 * storage worker saves the result in one transaction.
 */
export async function addSource(
    context: Context,
    source: Pick<NewSource, 'projectId' | 'groupId' | 'title' | 'input'>
): Promise<Source> {
    const reading = await read(context, source.input);

    return context.stores(context.actionId).sources.create({ ...source, ...reading });
}

/** The Sources that are read again now. */
const reading = new Map<string, Promise<void>>();

/**
 * Reads a saved Source again when an older pipeline or another user dictionary read it. The page of a
 * Source and the recount of its Project can ask at the same time, and get the same answer.
 */
export function refreshSource(context: Context, id: string): Promise<void> {
    const running = reading.get(id) ?? readAgain(context, id).finally(() => reading.delete(id));
    reading.set(id, running);

    return running;
}

async function readAgain(context: Context, id: string): Promise<void> {
    const { sources } = context.stores(context.actionId);
    const [outdated] = await sources.outdated({ id, pipelineVersion: PIPELINE_VERSION });

    if (outdated !== undefined) {
        const input = await sources.input(id);

        await sources.readAgain({ id, reading: await read(context, input) });
    }
}

async function read(
    { stores, tokenizer, actionId }: Context,
    input: SourceInput
): Promise<SourceReading> {
    const { texts, revision } = await stores(actionId).words.userWords();

    tokenizer.setUserWords(texts);

    return { ...(await readInTokenizer(tokenizer, input, actionId)), userWordsRevision: revision };
}
