import type { Source } from '@michigo/core/schemas';
import type { NewSource, ReadSource, SourceWords } from '@michigo/source';

import type { RpcContext } from './rpc/base';

/**
 * Reads a Source and saves it. Main only passes it on: the tokenizer process reads the text, and the
 * storage worker saves the result in one transaction.
 */
export async function addSource(
    { stores, tokenizer, actionId }: Pick<RpcContext, 'stores' | 'tokenizer' | 'actionId'>,
    source: Pick<NewSource, 'projectId' | 'title' | 'input'>
): Promise<Source> {
    const { words, sources } = stores(actionId);

    tokenizer.setUserWords(await words.userWords());
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- tokenizer-process.ts runs `readSourceWords`.
    const read = (await tokenizer.run(source.input, actionId)) as ReadSource & SourceWords;

    return sources.create({ ...source, ...read });
}
