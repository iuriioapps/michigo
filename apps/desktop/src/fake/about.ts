// shortcut: fixture data, until Reference data reports the licenses of what is installed.

/** The data a learner installed, with its license and attribution as the provider asks. */
export const credits: { name: string; license: string }[] = [
    { name: 'JMdict, JMnedict', license: 'CC BY-SA 4.0, EDRDG' },
    { name: 'KANJIDIC2', license: 'CC BY-SA 4.0, EDRDG. SKIP codes: Jack Halpern' },
    { name: 'JLPT vocabulary list', license: 'CC BY, Jonathan Waller' },
    { name: 'Jiten global list', license: 'CC BY-SA 4.0, Jiten' },
    { name: 'UniDic Pitch dictionary', license: 'BSD 3-clause, NINJAL' }
];

/** The data folder main reports; the macOS default here. */
export const dataFolder = '~/Library/Application Support/Michigo';

/** The UniDic build the Tokenizer dictionary was made from. */
export const tokenizerBuild = 'UniDic 2025.12';
