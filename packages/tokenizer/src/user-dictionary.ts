import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { type Dictionary, type UserDictionary, loadUserDictionaryFor } from 'lindera';

import { USER_WORD } from './pieces';

/**
 * The learner's own words, each of which wins wherever its exact text appears. Lindera reads them
 * only from a file, which goes at once because it holds what the learner reads.
 */
export function openUserDictionary(
    words: readonly string[],
    dictionary: Dictionary
): UserDictionary | undefined {
    // No phrase holds a space, so such a word can never match.
    const rows = [...new Set(words)]
        .filter(word => word !== '' && !/\s/u.test(word))
        .map(word => `"${word.replaceAll('"', '""')}",${USER_WORD},*`);

    if (rows.length === 0) {
        return undefined;
    }
    const dir = mkdtempSync(path.join(tmpdir(), 'michigo-words-'));

    try {
        const file = path.join(dir, 'words.csv');
        writeFileSync(file, rows.join('\n'));

        return loadUserDictionaryFor(file, dictionary);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}
