import process from 'node:process';

import { expect, it } from 'vitest';

import { openDatabase } from '../open';
import { createStores } from '../stores';
import { dataDir as dataDirFixture } from '../test/fixtures';
import { REFERENCE_LIBRARY, seedLibrary } from './library';

const test = it.extend('dataDir', dataDirFixture);
const COUNTS = `SELECT (SELECT count(*) FROM sources) AS sources, (SELECT count(*) FROM words) AS words,
    (SELECT count(*) FROM sentences) AS sentences, (SELECT count(*) FROM occurrences) AS occurrences,
    (SELECT sum(known) FROM words) AS known`;

test('fills a library with every word', async ({ dataDir }) => {
    using db = await openDatabase({ dataDir, now: () => 0 });

    await seedLibrary(createStores(db, () => 0), { sources: 4, words: 50, sentencesPerSource: 10 });

    expect({ ...db.prepare(COUNTS).get() }).toEqual({
        sources: 4,
        words: 50,
        sentences: 40,
        occurrences: 200,
        known: 10
    });
    // Each occurrence stands where its word is written.
    expect(
        db
            .prepare(
                `SELECT count(*) AS wrong FROM occurrences o
                JOIN sentences s ON s.id = sentence_id JOIN spellings p ON p.id = spelling_id
                WHERE substr(s.text, o.offset + 1, o.length) <> p.text`
            )
            .get()?.['wrong']
    ).toBe(0);
});

/**
 * Writes the reference library into the folder in `MICHIGO_LIBRARY_DIR`, for a look at a budget in the
 * app: pnpm test --project @michigo/storage library
 */
it.runIf(process.env['MICHIGO_LIBRARY_DIR'])('writes the reference library', { timeout: 600_000 }, async () => {
    const dataDir = process.env['MICHIGO_LIBRARY_DIR'] ?? '';
    using db = await openDatabase({ dataDir, now: () => 0 });

    await seedLibrary(createStores(db, () => 0), REFERENCE_LIBRARY);

    expect(db.prepare(COUNTS).get()).toMatchObject({ sources: 3000, words: 50_000 });
});
