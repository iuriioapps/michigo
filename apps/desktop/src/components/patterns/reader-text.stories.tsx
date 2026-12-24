import { fn } from 'storybook/test';
import preview from '../../../.storybook/preview';
import { Button } from '../ui/button';
import { TextLink } from '../ui/link';
import { Meta } from '../ui/meta';
import { type JlptLevel, type ReaderSentence, type ReaderToken, ReaderText } from './reader-text';

const levels: JlptLevel[] = [1, 2, 3, 4, 5];

// `text:flags`: a digit is the JLPT level, u unknown, x Unrecognized, s Stopword, g Grammar Pattern.
function sentence(id: string, source: string): ReaderSentence {
    return {
        id,
        tokens: source.split(' ').map((item): ReaderToken => {
            const [text = '', flags = ''] = item.split(':');

            if ('、。'.includes(text)) {
                return { text, wordId: null };
            }

            return {
                text,
                wordId: text,
                unknown: flags.includes('u'),
                unrecognized: flags.includes('x'),
                stopword: flags.includes('s'),
                patternIds: flags.includes('g') ? [`pattern-${text}`] : [],
                jlpt: levels.find(level => flags.includes(String(level))) ?? null
            };
        })
    };
}

const arrival = [
    sentence('s1', '旅:3 の 魔法使い:u は 、 小さな:5 村:u3 に 着い:4 た 。'),
    sentence('s2', '村:u3 の 人たち:4 は 雪:u の 中:5 で 彼女:4 を 待っていた:u5 。')
];
const winter = [
    sentence('s3', '長い:5 冬:5 が 終わら:4 なければならない:g 、 と 誰も:5 が 思っ:4 て い た 。'),
    sentence(
        's4',
        'ネイラ:x という:s 名前:5 を 聞い:5 たことがある:g 人:5 は 、 ほとんど:3 いなかっ:5 た 。'
    )
];
const prose = [
    { id: 'p1', sentences: arrival },
    { id: 'p2', sentences: winter }
];
const lines = [...arrival, ...winter].map(({ id, ...rest }) => ({
    id: `line-${id}`,
    sentences: [{ id, ...rest }]
}));

const meta = preview.meta({
    component: ReaderText,
    args: { layout: 'prose', blocks: prose, onPlay: fn() }
});

const marks: [string, string][] = [
    ['known', '小さな:5'],
    ['unknown', '魔法使い:u'],
    ['Unrecognized', 'ネイラ:x'],
    ['Grammar Pattern', 'てしまって:g'],
    ['likely name: no mark', 'ロアン'],
    ['in Stopwords: dimmed', 'という:s'],
    ['N5', '中:5'],
    ['N4', '彼女:4'],
    ['N3', '村:3'],
    ['N2', '冒険:2'],
    ['N1', '杖:u1']
];

export const WordMarks = meta.story({
    render: () => (
        <div className="grid grid-cols-[max-content_1fr] items-center gap-x-6 gap-y-2">
            {marks.map(([label, source]) => (
                <div key={label} className="contents">
                    <Meta>{label}</Meta>
                    <ReaderText
                        layout="prose"
                        colorByJlpt={label.startsWith('N')}
                        blocks={[{ id: label, sentences: [sentence(label, source)] }]}
                    />
                </div>
            ))}
        </div>
    )
});

// The focused word of ReaderKeyboard: the outline stays while its detail is open.
export const Prose = meta.story({ args: { focusedToken: 15 } });

export const ProseJlpt = meta.story({ args: { colorByJlpt: true } });

export const ProseNoHighlight = meta.story({ args: { highlightUnknown: false } });

// A fixed color set takes the light marks; a color scheme per set comes with Reading options.
export const ProseSepia = meta.story({
    parameters: { themes: 'light' },
    args: { colors: { text: '#5b4636', background: '#f4ecd8' }, fontSize: 1.25 }
});

export const Lines = meta.story({ args: { layout: 'lines', blocks: lines, font: 'gothic' } });

export const LinesNoNumbers = meta.story({
    args: { layout: 'lines', blocks: lines, lineNumbers: false }
});

// A long episode: the play buttons and the re-render on an arrow key stay per Line.
// axe over 6,400 words takes about 30 s on a loaded machine and timed out; the Lines story
// checks the same markup, so this one is for scrolling and render time only.
// For scrolling by hand; `reader-text.test.tsx` measures the same 400 Lines. One theme,
// so the story's render time is the reader's own.
export const LongSource = meta.story({
    tags: ['!test'],
    parameters: { themes: 'light' },
    args: {
        layout: 'lines',
        blocks: Array.from({ length: 400 }, (_, index) => {
            const { sentences } = lines[index % lines.length] ?? { sentences: [] };

            return {
                id: `long-${String(index)}`,
                sentences: sentences.map(item => ({ ...item, id: `long-s-${String(index)}` }))
            };
        })
    }
});

export const Playing = meta.story({
    render: () => (
        <div className="flex flex-col gap-6">
            <ReaderText layout="prose" blocks={prose} playingId="s2" />
            <ReaderText layout="lines" blocks={lines} playingId="line-s3" />
        </div>
    )
});

const pattern = {
    kind: 'pattern',
    label: 'Grammar Pattern',
    content: (
        <>
            <div className="flex items-baseline gap-2">
                <span lang="ja" className="font-medium text-heading">
                    〜なければならない
                </span>
                <Meta>Grammar Pattern</Meta>
            </div>
            <span className="text-sm">Must; has to.</span>
            <div className="flex items-center gap-2">
                <Button size="sm">Mark Known</Button>
                <TextLink size="sm" href="#g" className="ml-auto">
                    Show in the Grammar tab
                </TextLink>
            </div>
        </>
    )
} as const;

const compound = {
    kind: 'compound',
    label: 'Make a Compound',
    content: (
        <>
            <span className="text-sm">
                Join <span lang="ja">小さな村</span> into one word.
            </span>
            <Button size="sm" variant="primary" className="self-start">
                Make a Compound
            </Button>
        </>
    )
} as const;

const grammar = { blocks: [{ id: 'p2', sentences: winter }], focusedToken: 4, popover: pattern };
const selection = {
    layout: 'lines',
    blocks: lines,
    focusedToken: 6,
    selection: { anchor: 5, focus: 6 },
    popover: compound
} as const;

export const Grammar = meta.story({ parameters: { themes: 'light' }, args: grammar });

export const GrammarDark = meta.story({ parameters: { themes: 'dark' }, args: grammar });

export const LinesCompound = meta.story({ parameters: { themes: 'light' }, args: selection });

export const LinesCompoundDark = meta.story({ parameters: { themes: 'dark' }, args: selection });
