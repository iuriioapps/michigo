// shortcut: fixture data, until the word features read words from main.
// Common words and invented names only, because the repository is public.

import type { WordDetailProps } from '@/components/patterns/word-detail';
import type { WordTableRow } from '@/components/patterns/word-table';

export interface FakeWord extends Omit<WordTableRow, 'occurrences' | 'sources'> {
    /** Occurrences in a whole Project. */
    occurrences: number;
    /** How many of a Project's Sources hold the word. */
    spread: number;
    partOfSpeech: 'noun' | 'verb' | 'adjective' | 'adverb' | 'expression' | 'name';
    /** In a Names list. */
    name?: boolean;
    /** An Unrecognized piece that looks like a name. */
    likelyName?: boolean;
}

type Row = [
    id: string,
    spelling: string,
    reading: string,
    meaning: string,
    occurrences: number,
    spread: number,
    jlpt: number | undefined,
    rank: number | undefined,
    known: boolean,
    partOfSpeech: FakeWord['partOfSpeech']
];

// The custom Word Lists each word is in; fake/lists.ts reads its members from here.
const memberships: Partial<Record<string, string[]>> = {
    taberu: ['Cooking'],
    yuki: ['Cooking'],
    ame: ['Cooking'],
    mahou: ['Magic words'],
    mahoutsukai: ['Magic words'],
    tegami: ['Magic words', '旅の言葉'],
    tabi: ['旅の言葉'],
    mura: ['旅の言葉'],
    mori: ['旅の言葉'],
    bouken: ['旅の言葉'],
    nakama: ['旅の言葉'],
    iku: ['敬語'],
    miru: ['敬語'],
    tomodachi: ['敬語']
};

const rows: Row[] = [
    ['mahou', '魔法', 'まほう', 'magic', 512, 9, 3, 1204, false, 'noun'],
    ['mahoutsukai', '魔法使い', 'まほうつかい', 'magician', 266, 8, undefined, 5410, false, 'noun'],
    ['tabi', '旅', 'たび', 'journey; trip', 240, 9, 3, 2210, true, 'noun'],
    ['mura', '村', 'むら', 'village', 188, 7, 3, 1560, true, 'noun'],
    ['yuki', '雪', 'ゆき', 'snow', 171, 6, 5, 2310, false, 'noun'],
    ['mori', '森', 'もり', 'forest', 150, 6, 4, 2890, true, 'noun'],
    ['taberu', '食べる', 'たべる', 'to eat', 140, 9, 5, 402, true, 'verb'],
    ['iku', '行く', 'いく', 'to go', 133, 9, 5, 88, true, 'verb'],
    ['miru', '見る', 'みる', 'to see; to look', 129, 9, 5, 61, true, 'verb'],
    ['kishi', '騎士', 'きし', 'knight', 94, 5, undefined, 8022, false, 'noun'],
    ['tegami', '手紙', 'てがみ', 'letter', 88, 4, 1, 9870, false, 'noun'],
    ['kisetsu', '季節', 'きせつ', 'season', 75, 5, 1, 6733, false, 'noun'],
    ['nakama', '仲間', 'なかま', 'companion; friend', 72, 7, 3, 3120, false, 'noun'],
    ['bouken', '冒険', 'ぼうけん', 'adventure', 70, 6, 2, 4402, false, 'noun'],
    ['shizuka', '静か', 'しずか', 'quiet', 66, 6, 5, 1890, true, 'adjective'],
    ['hayai', '早い', 'はやい', 'early; fast', 61, 7, 5, 412, true, 'adjective'],
    ['wasureru', '忘れる', 'わすれる', 'to forget', 58, 6, 4, 1130, false, 'verb'],
    ['sagasu', '探す', 'さがす', 'to look for', 55, 6, 4, 1305, false, 'verb'],
    ['mamoru', '守る', 'まもる', 'to protect', 51, 5, 3, 1702, false, 'verb'],
    ['tomodachi', '友達', 'ともだち', 'friend', 49, 6, 5, 640, true, 'noun'],
    ['hikari', '光', 'ひかり', 'light', 47, 5, 3, 1980, false, 'noun'],
    ['kioku', '記憶', 'きおく', 'memory', 44, 5, 2, 2650, false, 'noun'],
    ['naru', '鳴る', 'なる', 'to ring; to sound', 41, 4, 3, 3820, false, 'verb'],
    ['mizuumi', '湖', 'みずうみ', 'lake', 39, 3, 3, 4410, false, 'noun'],
    ['furui', '古い', 'ふるい', 'old', 38, 6, 5, 980, true, 'adjective'],
    ['yukkuri', 'ゆっくり', 'ゆっくり', 'slowly', 36, 6, 4, 1540, true, 'adverb'],
    ['tsuyoi', '強い', 'つよい', 'strong', 35, 5, 5, 860, true, 'adjective'],
    ['seki', '関所', 'せきしょ', 'checkpoint', 33, 2, undefined, 15200, false, 'noun'],
    ['inoru', '祈る', 'いのる', 'to pray', 31, 4, 2, 5120, false, 'verb'],
    ['tashika', '確か', 'たしか', 'certain; if I remember right', 30, 6, 3, 1022, false, 'adverb'],
    ['yakusoku', '約束', 'やくそく', 'promise', 29, 5, 4, 1840, false, 'noun'],
    ['kitakaze', '北風', 'きたかぜ', 'north wind', 27, 3, undefined, 12030, false, 'noun'],
    ['toshokan', '図書館', 'としょかん', 'library', 26, 4, 5, 2402, true, 'noun'],
    ['hanabatake', '花畑', 'はなばたけ', 'flower field', 24, 2, undefined, 14820, false, 'noun'],
    ['ame', '雨', 'あめ', 'rain', 23, 4, 5, 1170, true, 'noun'],
    ['nemuru', '眠る', 'ねむる', 'to sleep', 22, 4, 3, 2780, false, 'verb'],
    ['sabishii', '寂しい', 'さびしい', 'lonely', 21, 4, 3, 3010, false, 'adjective'],
    ['douse', 'どうせ', 'どうせ', 'anyway; after all', 19, 4, 2, 2940, false, 'adverb'],
    [
        'kamoshirenai',
        'かもしれない',
        'かもしれない',
        'might; may',
        18,
        5,
        4,
        410,
        true,
        'expression'
    ],
    ['tooi', '遠い', 'とおい', 'far', 17, 4, 5, 1660, true, 'adjective'],
    ['hoshi', '星', 'ほし', 'star', 16, 3, 4, 2120, false, 'noun'],
    ['yoake', '夜明け', 'よあけ', 'dawn', 15, 3, 1, 7790, false, 'noun'],
    ['umibe', '海辺', 'うみべ', 'beach; seaside', 12, 2, 1, 9020, false, 'noun'],
    ['kakeru', '駆ける', 'かける', 'to run; to dash', 11, 3, 1, 8810, false, 'verb']
];

const names: [id: string, spelling: string, occurrences: number, spread: number][] = [
    ['miltia', 'ミルティア', 324, 9],
    ['roan', 'ロアン', 121, 7],
    ['neira', 'ネイラ', 39, 3]
];

const unrecognized: [
    id: string,
    spelling: string,
    occurrences: number,
    spread: number,
    likelyName?: boolean
][] = [
    ['rukasu', 'ルカース', 52, 4, true],
    ['hahaha', 'ハハハッ', 44, 5],
    ['uwa', 'うわっ', 31, 6],
    ['fumu', 'ふむふむ', 17, 3]
];

export const words: FakeWord[] = [
    ...rows.map(
        ([id, spelling, reading, meaning, occurrences, spread, jlpt, rank, known, pos]) => ({
            id,
            spelling,
            reading,
            meaning,
            kind: 'word' as const,
            occurrences,
            spread,
            jlpt,
            frequencyRank: rank,
            wordLists: memberships[id] ?? [],
            known,
            canPlay: true,
            partOfSpeech: pos
        })
    ),
    ...names.map(([id, spelling, occurrences, spread]) => ({
        id,
        spelling,
        kind: 'word' as const,
        occurrences,
        spread,
        wordLists: ['Names'],
        known: false,
        canPlay: true,
        partOfSpeech: 'name' as const,
        name: true
    })),
    ...unrecognized.map(([id, spelling, occurrences, spread, likelyName]) => ({
        id,
        spelling,
        likelyName,
        kind: 'unrecognized' as const,
        occurrences,
        spread,
        wordLists: [],
        known: false,
        canPlay: false,
        partOfSpeech: 'expression' as const
    }))
];

/** A row of a word table, with what the filters read. */
export interface FakeWordRow extends WordTableRow {
    partOfSpeech: FakeWord['partOfSpeech'];
    name: boolean;
    likelyName: boolean;
}

/**
 * The words of a Scope with their counts there. A Project spreads each word over `spread` of its
 * Sources, rotated by the word so each Source holds a different mix.
 */
export function wordsIn(sourceIds: readonly string[], scope: readonly string[]): FakeWordRow[] {
    return words.flatMap((word, index) => {
        // Rotate by the word, so each Source holds a different mix.
        const holding = sourceIds.filter(
            (_id, position) => (position + index) % sourceIds.length < word.spread
        );
        const inScope = holding.filter(id => scope.includes(id)).length;

        if (inScope === 0) {
            return [];
        }
        const share = Math.max(1, Math.round(word.occurrences / Math.max(1, holding.length)));
        const { spread: _spread, name = false, likelyName = false, ...row } = word;

        return [{ ...row, name, likelyName, occurrences: share * inScope, sources: inScope }];
    });
}

export function fakeWord(id: string): FakeWord | undefined {
    return words.find(word => word.id === id);
}

/** The Word Lists a word can join, for the Word detail and Add to Word List. */
export const wordLists = [
    { id: 'names', name: 'Names', scope: 'project' as const },
    { id: 'stopwords', name: 'Stopwords', scope: 'project' as const },
    { id: 'magic', name: 'Magic words', scope: 'project' as const },
    { id: 'cooking', name: 'Cooking', scope: 'global' as const }
];

/** The Dictionary every fixture gloss comes from. */
// Exported so the catalog check of src/test/screens.tsx counts its text as fixture data.
export const fixtureDictionary = 'JMdict';

/** Fuller entries for two words; every other word shows what its row knows. */
// Exported so the catalog check of src/test/screens.tsx counts its text as fixture data.
export const wordDetails: Record<string, Partial<WordDetailProps>> = {
    yuki: {
        translation: 'snow',
        kanji: [
            {
                character: '雪',
                strokes: 11,
                meanings: ['snow'],
                on: ['セツ'],
                kun: [{ reading: 'ゆき', current: true }]
            }
        ],
        examples: [
            {
                id: 'yuki-1',
                before: '',
                match: '雪',
                after: 'が静かに降っていた。',
                source: '第3話 古い村の雪'
            },
            {
                id: 'yuki-2',
                before: '北の村は',
                match: '雪',
                after: 'の中だった。',
                count: 2,
                source: '第11話 北の関所'
            }
        ],
        examplesScope: 'project',
        exampleCount: 17
    },
    mahou: {
        note: 'Compare 魔術, which sounds more formal.',
        longerEntries: [
            {
                id: 'mahoutsukai',
                spelling: '魔法使い',
                readings: [{ kana: 'まほうつかい' }],
                gloss: 'JMdict: magician; wizard; witch'
            }
        ]
    }
};

/** The Word detail of a row, from the row and the fuller fixtures. */
export function fakeWordDetail(row: FakeWordRow): WordDetailProps {
    const meaning = row.meaning;

    return {
        spelling: row.spelling,
        kind: row.kind === 'unrecognized' ? 'unrecognized' : row.name ? 'projectName' : row.kind,
        // An Unrecognized piece has no audio; a word shows Play, disabled while every Audio Source is off.
        audio: row.kind === 'unrecognized' ? undefined : row.canPlay ? 'on' : 'off',
        likelyName: row.likelyName,
        lemma: row.kind === 'unrecognized' ? undefined : row.spelling,
        readings: row.reading === undefined ? undefined : [{ kana: row.reading }],
        jlpt: row.jlpt,
        frequencyRank: row.frequencyRank,
        known: row.known,
        wordLists: wordLists.map(list => ({ ...list, member: row.wordLists.includes(list.name) })),
        headwords:
            meaning === undefined
                ? undefined
                : [
                      {
                          id: row.id,
                          spelling: row.spelling,
                          readings: row.reading === undefined ? [] : [{ kana: row.reading }],
                          dictionaries: [{ name: fixtureDictionary, senses: meaning.split('; ') }]
                      }
                  ],
        noEntryIn: row.kind === 'unrecognized' ? fixtureDictionary : undefined,
        ...wordDetails[row.id]
    };
}
