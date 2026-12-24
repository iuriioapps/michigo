import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { MichigoError } from '@michigo/core';
import { type Dictionary, Mode, type Token, Tokenizer, loadDictionary } from 'lindera';

import { SAMPLE_TEXT, type TokenizerBuild } from './build';

export type { Token } from 'lindera';

/**
 * Opens the Tokenizer dictionary in `dir`, and refuses any build but `build`.
 * It reads files synchronously, so it belongs in the tokenizer process.
 */
export function openDictionary(dir: string, build: TokenizerBuild): Dictionary {
    let lindera;
    let dictionary;
    let tokenHash;

    try {
        const metadata: unknown = JSON.parse(readFileSync(path.join(dir, 'metadata.json'), 'utf8'));
        lindera = Object(metadata).lindera_version;
        // Before the load: another version can have another file format.
        if (lindera === build.lindera) {
            dictionary = loadDictionary(dir);
            tokenHash = hashTokens(new Tokenizer(dictionary, Mode.normal()).tokenize(SAMPLE_TEXT));
        }
    } catch (error) {
        const missing = error instanceof Error && 'code' in error && error.code === 'ENOENT';

        throw new MichigoError(missing ? 'tokenizer.notInstalled' : 'tokenizer.unreadable', {
            cause: error
        });
    }
    if (dictionary === undefined || tokenHash !== build.tokenHash) {
        throw new MichigoError('tokenizer.wrongBuild');
    }

    return dictionary;
}

/** Covers whole tokens, so a change in any field shows, and not only one in the lexeme. */
export function hashTokens(tokens: readonly Token[]): string {
    const whole = tokens.map(({ surface, byteStart, byteEnd, isUnknown, details }) => [
        surface,
        byteStart,
        byteEnd,
        isUnknown,
        details
    ]);

    return createHash('sha256').update(JSON.stringify(whole)).digest('hex');
}
