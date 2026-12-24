import { createReadStream } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';

/** The columns of the UniDic lexicon that the table reads. */
const COST = 3;
const SPELLING = 14;
const READING = 25;
const ACCENTS = 28;
const LEXEME = 32;

/**
 * Builds the UniDic Pitch dictionary from the lexicon: a line for each dictionary-form spelling,
 * kana reading and lexeme, with its accent values. The columns are separated by tabs.
 *
 * Within one spelling and reading, the most common lexeme comes first. The same lexicon always
 * gives the same bytes.
 *
 * Usage: node accent-table.ts <lex.csv> <output.tsv>
 */
export async function buildAccentTable(lexicon: string, output: string): Promise<number> {
    const rows = new Map<string, Row>();

    for await (const line of createInterface({ input: createReadStream(lexicon) })) {
        const fields = splitCsv(line);
        const accents = fields[ACCENTS] ?? '';
        const [spelling = '', reading = '', lexeme = ''] = [
            fields[SPELLING],
            fields[READING],
            fields[LEXEME]
        ];
        if (accents === '' || accents === '*' || lexeme === '') {
            continue;
        }
        const pair = `${spelling}\t${reading}`;
        const key = `${pair}\t${lexeme}`;
        const cost = Number(fields[COST]);
        const known = rows.get(key);

        // A lexeme can have the pair in several conjugation rows. The cheapest one stands for it.
        if (known === undefined || cost < known.cost) {
            rows.set(key, { pair, key, cost, accents });
        }
    }
    const lines = [...rows.values()]
        .toSorted((a, b) => compare(a.pair, b.pair) || a.cost - b.cost || compare(a.key, b.key))
        .map(row => `${row.key}\t${row.accents}\n`);
    await writeFile(output, lines.join(''));

    return lines.length;
}

interface Row {
    readonly pair: string;
    readonly key: string;
    readonly cost: number;
    readonly accents: string;
}

/** By code unit, because a sort by language can change with the ICU version. */
function compare(a: string, b: string): number {
    if (a === b) {
        return 0;
    }

    return a < b ? -1 : 1;
}

/** UniDic quotes a field with a comma, such as the accent values `"1,0"`. */
function splitCsv(line: string): string[] {
    return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(
        ([, quoted, plain]) => quoted?.replaceAll('""', '"') ?? plain ?? ''
    );
}

if (import.meta.main) {
    const [lexicon = '', output = ''] = process.argv.slice(2);
    process.stdout.write(`${String(await buildAccentTable(lexicon, output))} lines\n`);
}
