import preview from '../../../.storybook/preview';
import { WordDetail, type WordDetailProps } from './word-detail';

const full: WordDetailProps = {
    spelling: '辛くなかった',
    inflection: 'negative, past',
    audio: 'on',
    lemma: '辛い',
    readings: [{ kana: 'からい', accent: 2 }],
    jlpt: 5,
    frequencyRank: 2871,
    partsOfSpeech: ['adjective', 'i-adjective'],
    partsOfSpeechChanged: true,
    known: false,
    wordLists: [
        { id: 'core', name: 'Core 2k', member: true },
        { id: 'frieren', name: 'フリーレン', member: false }
    ],
    cardQueue: 'none',
    translation: 'spicy',
    note: 'Also read つらい: painful. Check the sentence.',
    headwords: [
        {
            id: 'karai',
            spelling: '辛い',
            readings: [{ kana: 'からい', accent: 2 }],
            dictionaries: [
                {
                    name: 'JMdict',
                    senses: ['spicy; hot', 'salty', 'harsh (criticism); severe (punishment)']
                },
                { name: '大辞林 (imported)', senses: ['舌やのどを強く刺激する味である。'] }
            ]
        }
    ],
    otherReadings: [
        {
            id: 'tsurai',
            spelling: '辛い',
            readings: [{ kana: 'つらい', accent: 0 }],
            gloss: 'JMdict: 1. painful; bitter; heart-breaking 2. tough; difficult'
        }
    ],
    sameReading: [
        {
            id: 'karai-salty',
            spelling: '鹹い',
            readings: [{ kana: 'からい' }],
            tag: 'JMdict',
            gloss: 'salty (rarely written with this kanji)'
        }
    ],
    longerEntries: [
        {
            id: 'tsuraime',
            spelling: '辛い目に遭う',
            readings: [],
            tag: 'N1',
            gloss: 'JMdict: to have a hard time; to go through hardship.'
        }
    ],
    kanji: [
        {
            character: '辛',
            strokes: 7,
            on: ['シン'],
            kun: [
                { reading: 'から', okurigana: 'い', current: true },
                { reading: 'つら', okurigana: 'い' }
            ]
        }
    ],
    examples: [
        { id: 'e1', before: 'このカレーは', match: '辛くなかった', after: '', source: 'S01E04' },
        { id: 'e2', before: 'ちょっと', match: '辛い', after: 'ね', count: 3, source: 'S01E02' }
    ],
    examplesScope: 'project',
    exampleCount: 14
};

const meta = preview.meta({
    component: WordDetail,
    // The default panel width, as the artboard draws it.
    decorators: [
        Story => (
            <div className="w-[400px] rounded-lg border border-base bg-card p-5">
                <Story />
            </div>
        )
    ]
});

export const Full = meta.story({ args: full });

export const KnownQueued = meta.story({ args: { ...full, known: true, cardQueue: 'queued' } });

export const InAnki = meta.story({ args: { ...full, cardQueue: 'inAnki' } });

export const AnkiOff = meta.story({ args: { ...full, cardQueue: 'ankiOff' } });

// The Menu portals out of the side-by-side panels, so the open story has a light and a dark twin.
export const WordListsOpen = meta.story({
    args: full,
    parameters: { themes: 'light' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Add to Word List' }));
    }
});

export const WordListsOpenDark = meta.story({
    parameters: { themes: 'dark' },
    args: full,
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Add to Word List' }));
    }
});

export const Unrecognized = meta.story({
    args: {
        kind: 'unrecognized',
        spelling: 'ゼーリエ',
        likelyName: true,
        headwords: [],
        examples: [],
        exampleCount: 39
    }
});

export const Compound = meta.story({
    args: {
        kind: 'compound',
        spelling: '魔法使い',
        audio: 'on',
        readings: [{ kana: 'まほうつかい' }],
        partsOfSpeech: ['noun'],
        known: false,
        cardQueue: 'none'
    }
});

export const Promoted = meta.story({
    args: { kind: 'promoted', spelling: 'ゼーリエ', audio: 'on', partsOfSpeech: ['proper noun'] }
});

export const ProjectName = meta.story({
    args: { kind: 'projectName', spelling: 'フリーレン', known: false }
});

export const GlobalName = meta.story({
    args: { kind: 'globalName', spelling: 'ヒンメル', known: true }
});

export const Stopword = meta.story({
    args: { kind: 'stopword', spelling: 'という', readings: [{ kana: 'という' }] }
});

export const NoDictionaryEntry = meta.story({
    args: {
        spelling: 'ググる',
        readings: [{ kana: 'ググル' }],
        translation: '',
        headwords: []
    }
});

export const NoDictionaryInstalled = meta.story({
    args: {
        spelling: '待つ',
        readings: [{ kana: 'まつ' }],
        headwords: [],
        dictionaryInstalled: false
    }
});

export const AudioOff = meta.story({
    args: { spelling: '待つ', audio: 'off', readings: [{ kana: 'まつ', accent: 1 }] }
});

export const SeveralPitchValues = meta.story({
    args: {
        spelling: '皆',
        lemma: '皆',
        readings: [
            { kana: 'みな', accent: 2 },
            { kana: 'みな', accent: 0 }
        ]
    }
});
