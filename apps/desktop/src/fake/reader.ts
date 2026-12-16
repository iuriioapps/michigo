// shortcut: fixture data, until the reader reads a Source's Lines and tokens from main.
// Every sentence is invented, because the repository is public.

import type { JlptLevel, ReaderBlock, ReaderToken } from '@/components/patterns/reader-text';

import { words } from './words';

const punctuation = '、。「」…！？';
const levels: JlptLevel[] = [1, 2, 3, 4, 5];

// `text` or `text+g:patternId` for a token that starts a Grammar Pattern. A token whose
// spelling is in the word fixtures takes that word's marks.
function token(item: string): ReaderToken {
    const [text = '', pattern] = item.split('+g:');

    if (punctuation.includes(text)) {
        return { text, wordId: null };
    }
    const word = words.find(candidate => candidate.spelling === text);
    const jlpt = levels.find(level => level === word?.jlpt) ?? null;

    return {
        text,
        wordId: word?.id ?? `token-${text}`,
        unknown: word !== undefined && !word.known,
        unrecognized: word?.kind === 'unrecognized',
        patternIds: pattern === undefined ? [] : [pattern],
        jlpt
    };
}

function sentence(id: string, source: string) {
    return { id, tokens: source.split(' ').map(token) };
}

const arrival = sentence('s1', '旅 の 魔法使い は 、 小さな 村 に 着い た 。');
const waiting = sentence('s2', '村 の 人たち は 雪 の 中 で 彼女 を 待っていた 。');
const late = sentence(
    's3',
    '「 遅れ てしまって+g:teshimau 、 ごめんなさい 」 と 彼女 は 言っ た 。'
);
const winter = sentence(
    's4',
    '長い 冬 が 終わら なければならない+g:nakereba 、 と 誰も が 思っ て い た 。'
);
const name = sentence(
    's5',
    'ルカース という 名前 を 聞い たことがある+g:takotogaaru 人 は 、 ほとんど いなかっ た 。'
);
const walk = sentence(
    's6',
    'それでも ミルティア は 、 ロアン の 古い 手紙 を 手 に 、 ゆっくり と 歩き 出し た 。'
);
const forest = sentence('s7', '森 の 図書館 で 、 二人 は 静か に 冒険 の 記憶 を 探し た 。');

/** Text Sources read as paragraphs. */
export const proseBlocks: ReaderBlock[] = [
    { id: 'p1', sentences: [arrival, waiting] },
    { id: 'p2', sentences: [late] },
    { id: 'p3', sentences: [winter, name] },
    { id: 'p4', sentences: [walk, forest] }
];

/** Subtitles and lyrics read as numbered Lines. */
export const lineBlocks: ReaderBlock[] = [arrival, waiting, late, winter, name, walk, forest].map(
    line => ({ id: `line-${line.id}`, sentences: [line] })
);
