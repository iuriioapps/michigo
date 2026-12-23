import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it as base } from 'vitest';

import { buildAccentTable } from './accent-table.ts';
import { compact } from './compact.ts';

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dir', async ({}, { onCleanup }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-scripts-'));
    onCleanup(() => rm(dir, { recursive: true, force: true }));

    return dir;
});

describe('compact', () => {
    it('joins ids with the same costs, and keeps the cost of every pair of words', async ({
        dir
    }) => {
        const source = path.join(dir, 'source');
        const output = path.join(dir, 'output');
        await mkdir(source);
        // One row for each left id. Right ids 1 and 2 have the same costs, and so have left ids 1
        // and 3, once those two are one. No word uses right id 3 or left id 2.
        const costs = [
            [0, 5, 5, 9],
            [10, 20, 20, 1],
            [7, 7, 8, 2],
            [10, 20, 20, 2],
            [-300, 30, 30, 3]
        ];
        await writeFile(
            path.join(source, 'matrix.bin'),
            Buffer.concat([
                Buffer.from(new Uint16Array([4, 5]).buffer),
                Buffer.from(new Int16Array(costs.flat()).buffer)
            ])
        );
        const words = [
            { surface: '灯り', left: 1, right: 1 },
            { surface: '通り', left: 3, right: 2 },
            { surface: '"1,000"', left: 4, right: 1 }
        ];
        const rows = words.map(
            ({ surface, left, right }) =>
                `${surface},${String(left)},${String(right)},50,名詞,"1,0"`
        );
        await writeFile(path.join(source, 'lex.csv'), `${rows.join('\n')}\n`);
        await writeFile(path.join(source, 'unk.def'), 'KANJI,4,2,900,名詞');
        await writeFile(path.join(source, 'char.def'), 'DEFAULT 0 1 0\n');

        await compact(source, output);

        const read = (name: string) => readFile(path.join(output, name), 'utf8');
        const [size, ...cells] = (await read('matrix.def')).trimEnd().split('\n');
        const cost = new Map(
            cells.map((cell): [string, string] => {
                const [right = '', left = '', value = ''] = cell.split(' ');

                return [`${right} ${left}`, value];
            })
        );
        const newRows = (await read('lex.csv')).trimEnd().split('\n');
        const newWords = newRows.map((line, index) => {
            const surface = words[index]?.surface ?? '';
            const [left = '', right = '', ...rest] = line.slice(surface.length + 1).split(',');
            expect(line.startsWith(`${surface},`)).toBe(true);
            expect(rest.join(',')).toBe('50,名詞,"1,0"');

            return { left, right };
        });

        expect(size).toBe('2 3');
        expect(await read('unk.def')).toMatch(/^KANJI,\d,\d,900,名詞$/);
        expect(await read('char.def')).toBe('DEFAULT 0 1 0\n');
        for (const [i, before] of [{ left: 0, right: 0 }, ...words].entries()) {
            for (const [j, after] of [{ left: 0, right: 0 }, ...words].entries()) {
                const right = i === 0 ? '0' : newWords[i - 1]?.right;
                const left = j === 0 ? '0' : newWords[j - 1]?.left;
                expect(cost.get(`${String(right)} ${String(left)}`)).toBe(
                    String(costs[after.left]?.[before.right])
                );
            }
        }
    });

    it('refuses a matrix of another size', async ({ dir }) => {
        await writeFile(path.join(dir, 'matrix.bin'), Buffer.alloc(5));

        await expect(compact(dir, path.join(dir, 'output'))).rejects.toThrow(
            'matrix.bin does not have the size'
        );
    });
});

/** A row of the lexicon, with the columns that the table reads. */
function row(cost: number, spelling: string, reading: string, accents: string, lexeme: number) {
    const fields = Array.from({ length: 33 }, () => 'x');
    fields[3] = String(cost);
    fields[14] = spelling;
    fields[25] = reading;
    fields[28] = accents;
    fields[32] = String(lexeme);

    return fields.join(',');
}

describe('buildAccentTable', () => {
    it('gives one line for each lexeme, the most common first', async ({ dir }) => {
        const lexicon = path.join(dir, 'lex.csv');
        const output = path.join(dir, 'accents.tsv');
        await writeFile(
            lexicon,
            [
                row(900, '来る', 'クル', '0', 20),
                row(100, '来る', 'クル', '1', 10),
                row(300, '来る', 'クル', '"1,0"', 20),
                row(100, '箸', 'ハシ', '1', 30),
                row(100, '、', '、', '*', 40),
                row(100, '々', '', '', 50)
            ].join('\n')
        );

        const lines = await buildAccentTable(lexicon, output);

        expect(lines).toBe(3);
        expect(await readFile(output, 'utf8')).toBe(
            '来る\tクル\t10\t1\n来る\tクル\t20\t1,0\n箸\tハシ\t30\t1\n'
        );
    });
});
