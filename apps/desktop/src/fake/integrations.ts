// shortcut: fixture data, until the Audio and Anki features read their setup from main.

export interface AudioSource {
    /** Also the catalog key of the source's terms and setup text. */
    id: 'recordedA' | 'recordedB' | 'local' | 'os' | 'polly' | 'azure' | 'google';
    name: string;
    kind: 'recorded' | 'custom' | 'os' | 'cloud';
    /** The learner's own setup: a URL template, or the values the catalog text takes. */
    setup?: { url?: string; voice?: string; region?: string; voices?: number; words?: number };
    on: boolean;
}

export const audioSources: AudioSource[] = [
    { id: 'recordedA', name: 'Recorded word archive', kind: 'recorded', on: false },
    {
        id: 'recordedB',
        name: 'Open word recordings',
        kind: 'recorded',
        setup: { words: 6355 },
        on: false
    },
    {
        id: 'local',
        name: 'Local audio server',
        kind: 'custom',
        setup: { url: 'http://localhost:5050/?term={term}&reading={reading}' },
        on: false
    },
    { id: 'os', name: 'System voice', kind: 'os', setup: { voice: 'Kyoko' }, on: true },
    {
        id: 'polly',
        name: 'AWS Polly',
        kind: 'cloud',
        setup: { region: 'ap-northeast-1', voice: 'Kazuha' },
        on: false
    },
    { id: 'azure', name: 'Azure', kind: 'cloud', setup: { voices: 12 }, on: false },
    { id: 'google', name: 'Google', kind: 'cloud', setup: { voices: 41 }, on: false }
];

/** The voices the system offers, the first one chosen. */
export const osVoices = ['Kyoko', 'Otoya'];

/** AWS Polly's regions and Japanese voices. */
export const pollyRegions = ['ap-northeast-1', 'us-east-1', 'eu-central-1'];
export const pollyVoices: { name: string; gender: 'female' | 'male' }[] = [
    { name: 'Kazuha', gender: 'female' },
    { name: 'Takumi', gender: 'male' },
    { name: 'Tomoko', gender: 'female' }
];

export const audioCacheUsedMb = 212;

export const ankiVersion = '26.09';
export const ankiAddress = 'http://127.0.0.1:8765';
export const ankiTags = 'michigo';

export const ankiRules: { id: string; noteType: string; field: string; deck?: string }[] = [
    { id: 'rule-1', noteType: 'Core 2k', field: 'Expression' },
    { id: 'rule-2', noteType: 'Mining', field: 'Word', deck: 'Japanese::Mining' }
];

export const ankiDecks = ['Japanese::Core', 'Japanese::Mining'];
export const ankiNoteTypes = ['Core 2k', 'Mining'];

/** The note fields of a card format and the template each takes, as a Yomitan setup writes them. */
export const cardTemplates: Record<
    'expression' | 'reading',
    { field: string; template: string }[]
> = {
    expression: [
        { field: 'Word', template: '{expression}' },
        { field: 'Reading', template: '{furigana-plain}' },
        { field: 'Meaning', template: '{glossary}' },
        { field: 'Pitch', template: '{pitch-accent-graphs}' },
        { field: 'Sentence', template: '{sentence}' },
        { field: 'More sentences', template: '{examples}' },
        { field: 'Audio', template: '{audio}{sentence-audio}' },
        { field: 'Source', template: '{document-title}' },
        { field: 'Notes', template: '' }
    ],
    reading: [
        { field: 'Reading', template: '{furigana-plain}' },
        { field: 'Meaning', template: '{glossary}' },
        { field: 'Word', template: '{expression}' },
        { field: 'Sentence', template: '{sentence}' },
        { field: 'Audio', template: '{audio}' },
        { field: 'Notes', template: '' }
    ]
};

export const markers = [
    '{expression}',
    '{reading}',
    '{furigana-plain}',
    '{glossary}',
    '{pitch-accent-graphs}',
    '{sentence}',
    '{examples}',
    '{audio}',
    '{sentence-audio}',
    '{document-title}'
];
