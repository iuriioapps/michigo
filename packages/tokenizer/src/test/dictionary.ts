import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { Metadata, Mode, Tokenizer, buildDictionary, loadDictionary } from 'lindera';

import { SAMPLE_TEXT, type TokenizerBuild } from '../build';
import { hashTokens } from '../dictionary';

/** The folder of the real Tokenizer dictionary. The suites that read it are skipped without one. */
export const realDictionary = process.env['MICHIGO_TOKENIZER_DICT'] ?? '';

if (process.env['CI'] !== undefined && realDictionary === '') {
    throw new Error('CI must run the tests with the real dictionary: set MICHIGO_TOKENIZER_DICT.');
}

/** The surface of each word, and the details that differ from `*`, by their place. */
const words: [surface: string, details: Record<number, string>][] = [
    ['古い', { 0: '形容詞', 6: 'フルイ', 7: '古い', 10: '古い', 21: 'フルイ' }],
    ['本', { 0: '名詞', 6: 'ホン', 7: '本', 10: '本', 21: 'ホン' }],
    ['を', { 0: '助詞', 6: 'ヲ', 7: 'を', 10: 'を', 21: 'ヲ' }]
];
const DETAILS = 29;

const row = (surface: string, cost: number, details: Record<number, string>) =>
    [
        surface,
        0,
        0,
        cost,
        ...Array.from({ length: DETAILS }, (_, index) => details[index] ?? '*')
    ].join(',');

/** Builds a dictionary of a few words with the real Lindera, in a new folder. */
export async function buildTinyDictionary(): Promise<{
    dir: string;
    build: TokenizerBuild;
    remove: () => Promise<void>;
}> {
    const root = await mkdtemp(path.join(tmpdir(), 'michigo-tokenizer-'));
    const dir = path.join(root, 'dictionary');
    const files = {
        'lex.csv': words.map(([surface, details]) => row(surface, 10, details)).join('\n'),
        'unk.def': ['DEFAULT', 'KANJI', 'HIRAGANA', 'KATAKANA']
            .map(name => row(name, 5000, { 0: '名詞' }))
            .join('\n'),
        'char.def': [
            'DEFAULT 0 1 0',
            'KANJI 0 0 2',
            'HIRAGANA 0 1 0',
            'KATAKANA 1 1 0',
            '0x3041..0x309F HIRAGANA',
            '0x30A1..0x30FF KATAKANA',
            '0x4E00..0x9FFF KANJI'
        ].join('\n'),
        'matrix.def': '1 1\n0 0 0\n',
        'metadata.json': JSON.stringify({
            format_version: 2,
            name: 'tiny',
            encoding: 'UTF-8',
            default_word_cost: -10_000,
            default_left_context_id: 0,
            default_right_context_id: 0,
            default_field_value: '*',
            flexible_csv: true,
            skip_invalid_cost_or_id: false,
            normalize_details: false,
            connection_id_mapping: false,
            dictionary_schema: {
                fields: [
                    'surface',
                    'left_context_id',
                    'right_context_id',
                    'cost',
                    'part_of_speech',
                    ...Array.from({ length: 5 }, (_, index) => `field_${String(index)}`),
                    'reading',
                    ...Array.from({ length: 22 }, (_, index) => `field_${String(index + 6)}`)
                ]
            },
            user_dictionary_schema: { fields: ['surface', 'part_of_speech', 'reading'] }
        })
    };

    await Promise.all(
        Object.entries(files).map(async ([name, text]) => writeFile(path.join(root, name), text))
    );
    buildDictionary(root, dir, Metadata.fromJsonFile(path.join(root, 'metadata.json')));
    const tokens = new Tokenizer(loadDictionary(dir), Mode.normal()).tokenize(SAMPLE_TEXT);

    return {
        dir,
        build: { name: 'tiny', lindera: '7.4.2', tokenHash: hashTokens(tokens) },
        // Windows deletes no file that Lindera still maps, and Lindera has no way to close one.
        remove: async () => {
            await rm(root, { recursive: true, force: true }).catch((error: unknown) => {
                if (process.platform !== 'win32') {
                    throw error;
                }
            });
        }
    };
}
