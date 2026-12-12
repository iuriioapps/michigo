// shortcut: fixture data, until the Search feature queries words and Sentences in main.

import { lineBlocks } from './reader';
import { projectSources, sourcesOf } from './sources';
import { wordsIn, type FakeWordRow } from './words';

export interface FakeSentence {
    id: string;
    text: string;
    projectId: string;
    sourceId: string;
    source: string;
}

// The reader's Lines, spread over the Sources of the first Project.
const hoshi = sourcesOf('hoshi');
export const sentences: FakeSentence[] = lineBlocks.flatMap((block, index) => {
    const source = hoshi[index % hoshi.length];

    return source === undefined
        ? []
        : block.sentences.map(sentence => ({
              id: sentence.id,
              text: sentence.tokens.map(token => token.text).join(''),
              projectId: 'hoshi',
              sourceId: source.id,
              source: source.title
          }));
});

export type SearchScope = 'source' | 'project' | 'everything';

/** The words whose spelling or reading holds `query`, and the Sentences that hold it. */
export function searchFixtures(
    query: string,
    scope: SearchScope,
    projectId: string | undefined,
    sourceId: string | undefined
): { words: FakeWordRow[]; sentences: FakeSentence[] } {
    const ids =
        scope === 'source' && sourceId !== undefined
            ? [sourceId]
            : scope === 'project' && projectId !== undefined
              ? sourcesOf(projectId).map(source => source.id)
              : Object.keys(projectSources).flatMap(id => sourcesOf(id).map(source => source.id));
    const found = query === '' ? [] : wordsIn(ids, ids);

    return {
        words: found.filter(
            word => word.spelling.includes(query) || (word.reading?.includes(query) ?? false)
        ),
        sentences:
            query === ''
                ? []
                : sentences.filter(
                      sentence => ids.includes(sentence.sourceId) && sentence.text.includes(query)
                  )
    };
}
