import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Shrinks a UniDic source in MeCab format without changing a connection cost.
 *
 * A context id that no entry uses is dropped, and ids with the same costs become one. That takes
 * the matrix of UniDic 2025.12 from 1 GB to a size worth downloading.
 *
 * Usage: node --max-old-space-size=8000 compact.ts <source folder> <output folder>
 */
export async function compact(source: string, output: string): Promise<void> {
    await mkdir(output, { recursive: true });
    const matrix = await readMatrix(path.join(source, 'matrix.bin'));
    const names = (await readdir(source)).filter(name => /^lex.*\.csv$/.test(name));
    const files = await Promise.all(
        [...names, 'unk.def'].map(async name => ({
            name,
            lines: (await readFile(path.join(source, name), 'utf8')).split('\n')
        }))
    );

    // Id 0 is the start and the end of a text, which no entry names.
    const usedLeft = new Set([0]);
    const usedRight = new Set([0]);
    for (const line of files.flatMap(file => file.lines)) {
        if (line !== '') {
            const { left, right } = parseRow(line);
            usedLeft.add(left);
            usedRight.add(right);
        }
    }

    // Joining ids on one side can make ids on the other side equal, so this runs until nothing changes.
    let lefts = sorted(usedLeft);
    let rights = sorted(usedRight);
    let leftOf = new Map<number, number>();
    let rightOf = new Map<number, number>();
    for (let before = Infinity; lefts.length + rights.length < before;) {
        before = lefts.length + rights.length;
        rightOf = joinEqual(sorted(usedRight), lefts, (right, left) => matrix.cost(right, left));
        rights = sorted(new Set(rightOf.values()));
        leftOf = joinEqual(sorted(usedLeft), rights, (left, right) => matrix.cost(right, left));
        lefts = sorted(new Set(leftOf.values()));
    }

    const newLeft = renumber(lefts, leftOf);
    const newRight = renumber(rights, rightOf);
    for (const { name, lines } of files) {
        const rows = lines.map(line => {
            if (line === '') {
                return line;
            }
            const { surface, left, right, rest } = parseRow(line);

            return `${surface},${String(newLeft.get(left))},${String(newRight.get(right))},${rest}`;
        });
        await writeFile(path.join(output, name), rows.join('\n'));
    }
    await copyFile(path.join(source, 'char.def'), path.join(output, 'char.def'));

    const text = createWriteStream(path.join(output, 'matrix.def'));
    text.write(`${String(rights.length)} ${String(lefts.length)}\n`);
    for (const [row, right] of rights.entries()) {
        const lines = lefts.map(
            (left, column) =>
                `${String(row)} ${String(column)} ${String(matrix.cost(right, left))}\n`
        );
        if (!text.write(lines.join(''))) {
            await once(text, 'drain');
        }
    }
    text.end();
    await once(text, 'finish');
}

interface Matrix {
    /** The cost of a word with the context id `left` after one with `right`. */
    cost(right: number, left: number): number;
}

/** `matrix.bin` holds two sizes and then the costs, all as 16 bits. `matrix.def` has the same as 8 GB of text. */
async function readMatrix(file: string): Promise<Matrix> {
    const bytes = await readFile(file);
    const rights = bytes.readUInt16LE(0);
    const lefts = bytes.readUInt16LE(2);
    if (bytes.length !== 4 + 2 * rights * lefts) {
        throw new Error('matrix.bin does not have the size that it names');
    }
    const costs = new Int16Array(bytes.buffer, bytes.byteOffset + 4, rights * lefts);

    return { cost: (right, left) => costs[right + rights * left] ?? Number.NaN };
}

/** Both the lexicon and `unk.def` start with the surface, the left id and the right id. */
function parseRow(line: string) {
    const match = /^(?<surface>"(?:[^"]|"")*"|[^,]*),(?<left>\d+),(?<right>\d+),(?<rest>.*)$/s.exec(
        line
    );
    if (match?.groups === undefined) {
        throw new Error(`not a dictionary row: ${line}`);
    }
    const { surface = '', left, right, rest = '' } = match.groups;

    return { surface, left: Number(left), right: Number(right), rest };
}

/** Gives each id the first id that has the same costs against all of `others`. */
function joinEqual(
    ids: number[],
    others: number[],
    cost: (id: number, other: number) => number
): Map<number, number> {
    const firstWith = new Map<string, number>();
    const costs = new Int16Array(others.length);

    return new Map(
        ids.map(id => {
            for (const [index, other] of others.entries()) {
                costs[index] = cost(id, other);
            }
            const key = createHash('sha256').update(costs).digest('base64');
            const first = firstWith.get(key) ?? id;
            firstWith.set(key, first);

            return [id, first];
        })
    );
}

/** Numbers the ids that are left from 0, and gives every old id its new number. */
function renumber(kept: number[], keptOf: Map<number, number>): Map<number, number> {
    const position = new Map(kept.map((id, index) => [id, index]));

    return new Map([...keptOf].map(([id, first]) => [id, position.get(first) ?? Number.NaN]));
}

function sorted(ids: Set<number>): number[] {
    return [...ids].toSorted((a, b) => a - b);
}

if (import.meta.main) {
    const [source = '', output = ''] = process.argv.slice(2);
    await compact(source, output);
}
