// shortcut: fixture data, until the CSV import and the Anki update read real files and notes.

/** A CSV file as the import reads it, with what its preview finds. */
export const csvFile = {
    name: 'known-words.csv',
    columns: [
        { name: 'expression', sample: '食べる', target: 'word' as const },
        { name: 'kana', sample: 'たべる', target: 'reading' as const },
        { name: 'meaning', sample: 'to eat', target: 'translation' as const },
        { name: 'memo', sample: '', target: 'note' as const },
        { name: 'deck', sample: 'Core', target: 'ignore' as const }
    ],
    preview: {
        rows: 412,
        newWords: 112,
        existing: 268,
        becomeKnown: 341,
        translations: 9,
        unrecognized: ['ググる', 'ルカース'],
        skipped: ['勉強する', '気がする', 'お母さん']
    }
};

/** What Update from Anki reads: the rules, then the words that a mature card makes Known. */
export const ankiUpdate = {
    noteTypes: ['Core 2k', 'Mining'],
    fields: ['Expression', 'Word', 'Reading', 'Meaning'],
    decks: ['Japanese::Core', 'Japanese::Mining'],
    notes: 5421,
    skippedSentences: 723,
    words: [
        {
            id: 'wasureru',
            spelling: '忘れる',
            reading: 'わすれる',
            meaning: 'to forget',
            from: 'Core 2k'
        },
        { id: 'mahou', spelling: '魔法', reading: 'まほう', meaning: 'magic', from: 'Mining' },
        { id: 'yuki', spelling: '雪', reading: 'ゆき', meaning: 'snow', from: 'Core 2k' },
        { id: 'tegami', spelling: '手紙', reading: 'てがみ', meaning: 'letter', from: 'Core 2k' },
        {
            id: 'bouken',
            spelling: '冒険',
            reading: 'ぼうけん',
            meaning: 'adventure',
            from: 'Mining'
        }
    ]
};
