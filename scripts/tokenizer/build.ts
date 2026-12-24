import path from 'node:path';

import { Metadata, Mode, TokenizerBuilder, buildDictionary } from 'lindera';

/**
 * Builds the Tokenizer dictionary from a compacted UniDic source, and checks that it loads.
 *
 * Usage: node build.ts <source folder> <output folder>
 */
const [source = '', output = ''] = process.argv.slice(2);
buildDictionary(
    source,
    output,
    Metadata.fromJsonFile(path.join(import.meta.dirname, 'metadata.json'))
);

const builder = new TokenizerBuilder();
builder.setDictionary(output);
builder.setMode(Mode.normal());
const tokens = builder.build().tokenize('やべぇ、雪だ');
// An older UniDic does not know やべぇ, and a wrong field list moves the lexeme id out of its place.
if (tokens.length !== 4 || tokens.some(token => token.isUnknown || token.details.length !== 29)) {
    throw new Error(`the new dictionary reads the test text as ${JSON.stringify(tokens)}`);
}
