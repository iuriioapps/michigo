import type { NewSource, SourceWord } from '@michigo/source';

import type { Stores } from '../stores';

export interface LibrarySize {
    readonly sources: number;
    readonly words: number;
    readonly sentencesPerSource: number;
}

/** The library that the budgets in `docs/quality-targets.md` name. */
export const REFERENCE_LIBRARY: LibrarySize = {
    sources: 3000,
    words: 50_000,
    sentencesPerSource: 400
};

const WORDS_PER_SENTENCE = 5;
const KANA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワガギグゲゴザジズゼゾダデドバビブベボパピプペポンー'.split('');
const KANJI = '日月火水木金土山川田人口手足目耳空海森林花草雨雪風雲石糸竹米貝車門音色光星朝昼夕夜春夏秋冬東西南北新古長短高低明暗重軽早遅強弱多少'.split('');
const PARTS_OF_SPEECH = ['名詞-普通名詞-一般', '名詞-固有名詞-一般', '動詞-一般', '形容詞-一般', '副詞'];

/**
 * Fills the stores with one Project of made-up words, the same for each run. The words follow a skewed
 * draw, so a few are common and most are rare. A fifth of the words is Known.
 */
export async function seedLibrary(
    { projects, sources, words }: Stores,
    size: LibrarySize
): Promise<string> {
    const random = createRandom(1);
    const pick = <Item>(items: readonly Item[]) => {
        const item = items[Math.floor(random() * items.length)];
        if (item === undefined) {
            throw new RangeError('Nothing to pick from');
        }

        return item;
    };
    const text = (from: readonly string[], length: number) =>
        Array.from({ length }, () => pick(from)).join('');
    const lexicon = Array.from({ length: size.words }, (_, index): SourceWord => {
        const reading = text(KANA, 2 + Math.floor(random() * 4));

        return {
            kind: 'lexeme',
            // Unlike the Spelling, unique.
            lexeme: `${text(KANJI, 2)}${String(index)}`,
            lexemeReading: reading,
            spelling: index % 7 === 0 ? reading : text(KANJI, 1 + Math.floor(random() * 3)),
            spellingReading: reading,
            partOfSpeech: pick(PARTS_OF_SPEECH)
        };
    });
    const { id: projectId } = await projects.create({ name: 'Reference library' });

    for (let number = 1; number <= size.sources; number += 1) {
        // Each Source brings its share of words that no other has, so the library holds every word.
        const share = size.words / size.sources;
        const own = Math.floor((number - 1) * share);
        const count = Math.floor(number * share) - own;

        await sources.create(createSource(projectId, number, own, count));
    }
    await words.setKnown({
        ids: Array.from({ length: Math.floor(size.words / 5) }, (_, index) => index * 5 + 1),
        known: true
    });

    return projectId;

    function createSource(project: string, number: number, own: number, count: number): NewSource {
        const places = new Map<number, number>();
        const occurrences: number[] = [];
        const sentences = Array.from({ length: size.sentencesPerSource }, (_, sentence) => {
            let sentenceText = '';

            for (let word = 0; word < WORDS_PER_SENTENCE; word += 1) {
                const nth = sentence * WORDS_PER_SENTENCE + word;
                const index = nth < count ? own + nth : Math.floor(size.words * random() ** 4);
                const entry = lexicon[index];
                const spelling = entry?.kind === 'lexeme' ? entry.spelling : '';
                const place = places.get(index) ?? places.size;

                places.set(index, place);
                occurrences.push(sentence, sentenceText.length, spelling.length, place);
                sentenceText += spelling;
            }

            return `${sentenceText}。`;
        });

        return {
            projectId: project,
            title: `Source ${String(number)}`,
            input: { content: sentences.join('\n') },
            format: 'text',
            pipelineVersion: 1,
            userWordsRevision: 0,
            lines: sentences.map(line => ({ text: line, sentences: [{ offset: 0, text: line }] })),
            words: [...places.keys()].flatMap(index => lexicon[index] ?? []),
            occurrences: Int32Array.from(occurrences)
        };
    }
}

/** Numbers from 0 to 1 that are the same for each run (mulberry32). */
function createRandom(seed: number): () => number {
    let state = seed;

    return () => {
        state = (state + 0x6d_2b_79_f5) | 0;
        let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
        mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
    };
}
