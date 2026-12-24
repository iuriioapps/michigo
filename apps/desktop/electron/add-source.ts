import type { Source } from '@michigo/core/schemas';
import type { NewSource } from '@michigo/source';

import { readInTokenizer } from './read-source-words';
import type { RpcContext } from './rpc/base';

/**
 * Reads a Source and saves it. Main only passes it on: the tokenizer process reads the text, and the
 * storage worker saves the result in one transaction.
 */
export async function addSource(
    { stores, tokenizer, actionId }: Pick<RpcContext, 'stores' | 'tokenizer' | 'actionId'>,
    source: Pick<NewSource, 'projectId' | 'groupId' | 'title' | 'input'>
): Promise<Source> {
    const { words, sources } = stores(actionId);

    tokenizer.setUserWords(await words.userWords());
    const read = await readInTokenizer(tokenizer, source.input, actionId);

    return sources.create({ ...source, ...read });
}
