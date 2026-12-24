import { screen } from 'storybook/test';

import { settled } from '@/test/settled';

import preview from '../../../.storybook/preview';
import { type PitchPattern, WordDetail, type WordDetailProps } from './word-detail';

// Fixtures hand-write the patterns that packages/pitch computes.
const sources = ['UniDic Pitch dictionary'];
const karai: PitchPattern = {
    morae: [
        { text: 'か', high: false },
        { text: 'ら', high: true },
        { text: 'い', high: false }
    ],
    position: 2,
    category: 'nakadaka',
    sources
};

const full: WordDetailProps = {
    spelling: '辛くなかった',
    inflection: 'negative, past',
    audio: 'on',
    lemma: '辛い',
    readings: [{ kana: 'からい', pitch: karai }],
    jlpt: 5,
    frequencyRank: 2871,
    partsOfSpeech: ['adjective', 'i-adjective'],
    partsOfSpeechChanged: true,
    known: false,
    wordLists: [
        { id: 'magic', name: 'Magic-related words', member: true, scope: 'project' },
        { id: 'journey', name: '旅の言葉', member: false, scope: 'project' },
        { id: 'cooking', name: 'Cooking', member: false, scope: 'global' }
    ],
    cardQueue: 'none',
    translation: 'spicy',
    note: 'Also read つらい: painful. Check the sentence.',
    headwords: [
        {
            id: 'karai',
            spelling: '辛い',
            readings: [{ kana: 'からい', pitch: karai }],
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
            readings: [
                {
                    kana: 'つらい',
                    pitch: {
                        morae: [
                            { text: 'つ', high: false },
                            { text: 'ら', high: true },
                            { text: 'い', high: true }
                        ],
                        position: 0,
                        category: 'heiban',
                        sources
                    }
                }
            ],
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
            meanings: ['spicy', 'bitter', 'hot', 'acrid'],
            on: ['シン'],
            kun: [
                { reading: 'から', okurigana: 'い', current: true },
                { reading: 'つら', okurigana: 'い' },
                { reading: 'かのと' }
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
            <div className="w-100 rounded-lg border border-base bg-card p-5">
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
        // axe runs after the play, so the menu must have finished fading in.
        await settled(await screen.findByRole('menu'));
    }
});

export const WordListsOpenDark = meta.story({
    ...WordListsOpen.input,
    parameters: { themes: 'dark' }
});

export const Unrecognized = meta.story({
    args: {
        kind: 'unrecognized',
        spelling: 'ネイラ',
        likelyName: true,
        noEntryIn: 'JMnedict',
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
    args: { kind: 'promoted', spelling: 'ネイラ', audio: 'on', partsOfSpeech: ['proper noun'] }
});

export const ProjectName = meta.story({
    args: { kind: 'projectName', spelling: 'ミルティア', known: false }
});

export const GlobalName = meta.story({
    args: { kind: 'globalName', spelling: 'ロアン', known: true }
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
    args: {
        spelling: '待つ',
        audio: 'off',
        readings: [
            {
                kana: 'まつ',
                pitch: {
                    morae: [
                        { text: 'ま', high: true },
                        { text: 'つ', high: false }
                    ],
                    position: 1,
                    category: 'atamadaka',
                    sources
                }
            }
        ]
    }
});

export const SeveralPitchValues = meta.story({
    args: {
        spelling: '皆',
        lemma: '皆',
        readings: [
            {
                kana: 'みな',
                pitch: {
                    morae: [
                        { text: 'み', high: false },
                        { text: 'な', high: true }
                    ],
                    position: 2,
                    category: 'odaka',
                    sources
                }
            },
            {
                kana: 'みな',
                pitch: {
                    morae: [
                        { text: 'み', high: false },
                        { text: 'な', high: true }
                    ],
                    position: 0,
                    category: 'heiban',
                    sources
                }
            }
        ]
    }
});

// A word whose other data is not stored: Known is the one thing to change.
export const ReadOnly = meta.story({
    args: {
        readOnly: true,
        spelling: '買っ',
        lemma: '買う',
        readings: [{ kana: 'かう' }],
        known: false
    }
});
