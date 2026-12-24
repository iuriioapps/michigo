import type { SourceWord } from '@michigo/core';
import { JAPANESE, type Source } from '@michigo/core/schemas';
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

/** The Sources that are read again now, and those that somebody asked for meanwhile. */
const reading = new Map<string, Promise<void>>();
const waiting = new Map<string, Promise<void>>();

/**
 * Reads a saved Source again when an older pipeline or another user dictionary read it. The page of a
 * Source and the recount of its Project can ask at the same time, and get the same answer. The run
 * before may not know the latest word of the learner, so that answer comes after it.
 */
export function refreshSource(context: Context, id: string): Promise<void> {
    const running = reading.get(id);

    if (running === undefined) {
        const run = readAgain(context, id).finally(() => reading.delete(id));
        reading.set(id, run);

        return run;
    }
    const next =
        waiting.get(id) ??
        running
            .catch(() => undefined)
            .then(() => {
                waiting.delete(id);

                return refreshSource(context, id);
            });
    waiting.set(id, next);

    return next;
}

async function readAgain(context: Context, id: string): Promise<void> {
    const { sources } = context.stores(context.actionId);
    const [outdated] = await sources.outdated({ id, pipelineVersion: PIPELINE_VERSION });

    if (outdated !== undefined) {
        const input = await sources.input(id);

        await sources.readAgain({ id, reading: await read(context, input) });
    }
}

const keyOf = (word: SourceWord) =>
    word.kind === 'lexeme' ? `${word.lexeme}\t${word.lexemeReading}` : word.text;

/** The words of a short text, as a Source would have them. A word in two Spellings comes once, in its first. */
export async function readWords(context: Context, content: string): Promise<readonly SourceWord[]> {
    // The tokenizer process would log it as an error, with each letter that the learner types.
    if (!JAPANESE.test(content)) {
        return [];
    }
    // By its name, because a text can start like a subtitle file.
    const { words } = await read(context, { content, fileName: 'text.txt' });
    const first = new Map(words.toReversed().map(word => [keyOf(word), word]));

    return words.filter(word => first.get(keyOf(word)) === word);
}

async function read(
    { stores, tokenizer, actionId }: Context,
    input: SourceInput
): Promise<SourceReading> {
    const { texts, revision } = await stores(actionId).words.userWords();

    tokenizer.setUserWords(texts);

    return { ...(await readInTokenizer(tokenizer, input, actionId)), userWordsRevision: revision };
}
