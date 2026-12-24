import { mkdir, mkdtemp, rm, symlink, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { BatchPlanSchema } from '@michigo/core/schemas';
import { describe, expect, it as base, vi } from 'vitest';

import { BATCH_MAX_FILES, planBatch, readBatch } from './batch';
import { SOURCE_FILE_MAX_BYTES } from './file';
import { centralRecord, renamed, writeZip } from './test/zip';

// A fresh folder per test, removed after it.
// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dir', async ({}, { onCleanup }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-batch-'));
    onCleanup(() => rm(dir, { recursive: true, force: true }));

    return dir;
});

async function writeFiles(dir: string, files: Record<string, string>): Promise<string> {
    for (const [name, content] of Object.entries(files)) {
        const file = path.join(dir, ...name.split('/'));
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, content);
    }

    return dir;
}

/** The path and the group of each file, in order. */
const placesOf = async (...paths: string[]) => {
    const { files } = BatchPlanSchema.parse(await planBatch(paths));

    return files.map(file => [file.path, file.group]);
};

const season = {
    '10.txt': '朝',
    '2.txt': '昼',
    'Season 2/1.txt': '夜',
    'Season 10/1.txt': '春',
    'Season 2/Extra/Deep/1.txt': '夏'
};
const seasonPlaces = [
    ['2.txt', undefined],
    ['10.txt', undefined],
    ['Season 2/1.txt', 'Season 2'],
    ['Season 2/Extra/Deep/1.txt', 'Season 2'],
    ['Season 10/1.txt', 'Season 10']
];

describe('planBatch', () => {
    it('makes a group of each first folder in one folder', async ({ dir }) => {
        await expect(placesOf(await writeFiles(dir, season))).resolves.toEqual(seasonPlaces);
    });

    it('makes the same of a zip, also when it packs one folder', async ({ dir }) => {
        const wrapped = Object.fromEntries(
            Object.entries(season).map(([name, text]) => [`Show/${name}`, text])
        );

        await expect(placesOf(await writeZip(path.join(dir, 'a.zip'), season))).resolves.toEqual(
            seasonPlaces
        );
        await expect(
            placesOf(
                await writeZip(path.join(dir, 'b.zip'), { ...wrapped, '__MACOSX/Show/._a.txt': '' })
            )
        ).resolves.toEqual(seasonPlaces);
    });

    it('makes one group of each folder and zip when there are several items', async ({ dir }) => {
        await writeFiles(dir, { 'Show/2.txt': '朝', 'Show/Extra/1.txt': '昼', '3.txt': '夜' });
        const zip = await writeZip(path.join(dir, 'Vol. 1.5.zip'), { 'Vol/a/1.txt': '春' });

        await expect(
            placesOf(path.join(dir, 'Show'), zip, path.join(dir, '3.txt'))
        ).resolves.toEqual([
            ['3.txt', undefined],
            ['Show/2.txt', 'Show'],
            ['Show/Extra/1.txt', 'Show'],
            ['Vol. 1.5/a/1.txt', 'Vol. 1.5']
        ]);
    });

    it('keeps the files of two folders apart that sort the same', async ({ dir }) => {
        await writeFiles(dir, { '1/a.txt': '朝', '01/b.txt': '昼', '1/c.txt': '夜' });

        await expect(placesOf(dir)).resolves.toEqual([
            ['01/b.txt', '01'],
            ['1/a.txt', '1'],
            ['1/c.txt', '1']
        ]);
    });

    it('gives each file its title, its format and the hash of its bytes', async ({ dir }) => {
        await writeFiles(dir, {
            '[sub] 朝 01.txt': '朝だ。',
            '夜.srt': '1\n00:00:01,000 --> 00:00:02,000\n夜だ。'
        });
        const zip = await writeZip(path.join(dir, 'a.zip'), { '朝.txt': '朝だ。' });

        const { files } = await planBatch([dir]);

        expect(files).toMatchObject([
            { title: '[sub] 朝 01', format: 'text', hash: expect.stringMatching(/^[\da-f]{64}$/) },
            { title: '夜', format: 'srt' }
        ]);
        const packed = await planBatch([zip]);
        expect(packed.files[0]?.hash).toBe(files[0]?.hash);
        // The import finds the file again by it.
        expect((await planBatch([dir])).files.map(({ id }) => id)).toEqual(
            files.map(({ id }) => id)
        );
    });

    it('says why it leaves a file out, and does not name hidden ones', async ({ dir }) => {
        await writeFiles(dir, {
            '.hidden.txt': '朝',
            '.git/a.txt': '朝',
            'cover.jpg': '',
            'a/01.en.srt': '1\n00:00:01,000 --> 00:00:02,000\nMorning.',
            'a/damaged.srt': '朝',
            'inner.zip': '',
            'long.txt': 'あ'.repeat(500_001)
        });
        const { files, skipped } = await planBatch([dir]);

        expect(files).toEqual([]);
        expect(skipped.toSorted((one, other) => one.path.localeCompare(other.path))).toEqual([
            { path: 'a/01.en.srt', reason: 'noJapanese' },
            { path: 'a/damaged.srt', reason: 'unreadable' },
            { path: 'cover.jpg', reason: 'format' },
            { path: 'inner.zip', reason: 'format' },
            { path: 'long.txt', reason: 'tooLong' }
        ]);
    });

    it('goes on when an item is damaged, encrypted or gone', async ({ dir }) => {
        await writeFiles(dir, { 'broken.zip': 'no zip', '朝.txt': '朝' });
        const encrypted = await writeZip(path.join(dir, 'locked.zip'), { 'a.txt': '朝' }, bytes => {
            bytes.writeUInt16LE(1, centralRecord(bytes) + 8);

            return bytes;
        });

        await expect(
            planBatch([
                path.join(dir, 'broken.zip'),
                encrypted,
                path.join(dir, 'gone.txt'),
                'relative.txt',
                path.join(dir, '朝.txt')
            ])
        ).resolves.toMatchObject({
            files: [{ title: '朝' }],
            skipped: [
                { path: 'broken.zip', reason: 'unreadable' },
                { path: 'locked/a.txt', reason: 'encrypted' },
                { path: 'gone.txt', reason: 'unreadable' },
                { path: 'relative.txt', reason: 'unreadable' }
            ]
        });
    });

    // Windows lets only an administrator make a link.
    it.skipIf(process.platform === 'win32')('follows no link', async ({ dir }) => {
        await writeFiles(dir, { 'real/朝.txt': '朝', 'chosen/夜.txt': '夜' });
        await symlink(path.join(dir, 'real'), path.join(dir, 'chosen', 'folder'));
        await symlink(path.join(dir, 'real', '朝.txt'), path.join(dir, 'chosen', 'file.txt'));

        const { files, skipped } = await planBatch([path.join(dir, 'chosen')]);

        expect(files.map(file => file.path)).toEqual(['夜.txt']);
        expect(skipped.map(({ reason }) => reason)).toEqual(['link', 'link']);
        await expect(planBatch([path.join(dir, 'chosen', 'folder')])).resolves.toMatchObject({
            files: [],
            skipped: [{ path: 'folder', reason: 'link' }]
        });
    });

    it('refuses a zip bomb and a path that leads out of a zip', async ({ dir }) => {
        const bomb = await writeZip(path.join(dir, 'bomb.zip'), {
            'a.txt': Buffer.alloc(10_000_000)
        });
        const escape = await writeZip(
            path.join(dir, 'escape.zip'),
            { '__/a.txt': '朝' },
            renamed('__/a.txt', '../a.txt')
        );

        await expect(planBatch([bomb])).resolves.toEqual({
            files: [],
            skipped: [],
            refused: { kind: 'unsafe', file: 'bomb.zip' }
        });
        await expect(planBatch([escape])).resolves.toMatchObject({
            refused: { kind: 'unsafe', file: 'escape.zip' }
        });
    });

    it('refuses a selection over a limit without reading a file', async ({ dir }) => {
        const large = path.join(dir, 'large');
        await writeFiles(large, { 'a.txt': '', 'b.jpg': '' });
        // A file that Michigo does not read can be of any size.
        await truncate(path.join(large, 'b.jpg'), SOURCE_FILE_MAX_BYTES + 1);
        await expect(planBatch([large])).resolves.toMatchObject({
            skipped: [{ path: 'b.jpg' }, { path: 'a.txt' }]
        });
        await truncate(path.join(large, 'a.txt'), SOURCE_FILE_MAX_BYTES + 1);
        await expect(planBatch([large])).resolves.toMatchObject({
            refused: { kind: 'fileTooLarge', file: 'a.txt' }
        });

        const total = path.join(dir, 'total');
        await writeFiles(
            total,
            Object.fromEntries(Array.from({ length: 52 }, (_, at) => [`${at}.txt`, '']))
        );
        for (let at = 0; at < 52; at += 1) {
            await truncate(path.join(total, `${at}.txt`), SOURCE_FILE_MAX_BYTES);
        }
        await expect(planBatch([total])).resolves.toMatchObject({ refused: { kind: 'tooLarge' } });
    });

    it('refuses too many files', async ({ dir }) => {
        const many = await writeZip(
            path.join(dir, 'many.zip'),
            Object.fromEntries(
                Array.from({ length: BATCH_MAX_FILES + 1 }, (_, at) => [`${at}.txt`, ''])
            )
        );
        const crowded = await writeZip(path.join(dir, 'crowded.zip'), { 'a.jpg': '' }, bytes => {
            bytes.writeUInt16LE(10_001, bytes.indexOf(Buffer.from('504b0506', 'hex')) + 10);

            return bytes;
        });

        await expect(planBatch([many])).resolves.toMatchObject({ refused: { kind: 'tooMany' } });
        await expect(planBatch([crowded])).resolves.toMatchObject({ refused: { kind: 'tooMany' } });
    });

    it('tells how far it is, and stops when it is told to', async ({ dir }) => {
        await writeFiles(dir, { '1.txt': '朝', '2.txt': '昼', '3.txt': '夜' });
        const controller = new AbortController();
        const onProgress = vi.fn<(done: number, total: number) => void>(done => {
            if (done === 1) {
                controller.abort();
            }
        });

        await expect(planBatch([dir], { signal: controller.signal, onProgress })).rejects.toThrow(
            'aborted'
        );
        expect(onProgress.mock.calls).toEqual([
            [0, 3],
            [1, 3]
        ]);
    });

    it('stops while it lists folders', async ({ dir }) => {
        await writeFiles(dir, { 'a/1.txt': '朝' });
        const controller = new AbortController();
        const planned = planBatch([dir], { signal: controller.signal });
        controller.abort();

        await expect(planned).rejects.toThrow('aborted');
    });

    it('counts the entries of all folders together', async ({ dir }) => {
        for (const folder of ['a', 'b']) {
            await mkdir(path.join(dir, folder));
            await Promise.all(
                Array.from({ length: 5001 }, (_, at) =>
                    writeFile(path.join(dir, folder, String(at)), '')
                )
            );
        }

        await expect(planBatch([path.join(dir, 'a')])).resolves.not.toHaveProperty('refused');
        await expect(planBatch([path.join(dir, 'a'), path.join(dir, 'b')])).resolves.toMatchObject({
            refused: { kind: 'tooMany' }
        });
    });

    it('tells the files of several items apart', async ({ dir }) => {
        await writeFiles(dir, {
            'x/Show/1.txt': '朝',
            'y/Show/1.txt': '昼',
            'x/Show/a/1.TXT': '夜',
            'y/Show/b/1.txt': '春'
        });

        const { files } = await planBatch(['x', 'y'].map(one => path.join(dir, one, 'Show')));

        expect(files.map(({ group }) => group)).toEqual(Array(4).fill('Show'));
        expect(new Set(files.map(({ id }) => id)).size).toBe(4);
    });

    it('unpacks no folder of a zip that has two', async ({ dir }) => {
        const zip = await writeZip(path.join(dir, 'a.zip'), { 'a/1.txt': '朝', 'b/1.txt': '昼' });

        await expect(placesOf(zip)).resolves.toEqual([
            ['a/1.txt', 'a'],
            ['b/1.txt', 'b']
        ]);
    });

    it('cuts a long name of a group, and makes none without a character to see', async ({
        dir
    }) => {
        const zip = await writeZip(path.join(dir, 'a.zip'), {
            [`${'a'.repeat(300)}/1.txt`]: '朝',
            '\u200B/1.txt': '昼'
        });

        const { files } = await planBatch([zip]);

        expect(new Set(files.map(({ group }) => group?.length))).toEqual(new Set([200, undefined]));
    });

    it('leaves out a link in a zip', async ({ dir }) => {
        const zip = await writeZip(path.join(dir, 'a.zip'), { '朝.txt': '夜.txt' }, bytes => {
            const record = centralRecord(bytes);
            bytes.writeUInt16LE(0x03_14, record + 4);
            bytes.writeUInt32LE(0o120_777 * 0x1_00_00, record + 38);

            return bytes;
        });

        await expect(planBatch([zip])).resolves.toEqual({
            files: [],
            skipped: [{ path: '朝.txt', reason: 'link' }]
        });
    });

    it('reads a file that packs well, and refuses one that packs too well', async ({ dir }) => {
        const packed = async (name: string, content: Uint8Array) =>
            planBatch([await writeZip(path.join(dir, name), { 'a.txt': content })]);
        // Small, so it does no harm.
        await expect(packed('small.zip', Buffer.alloc(1_000_000))).resolves.not.toHaveProperty(
            'refused'
        );
        const lines = Array.from({ length: 60_000 }, (_, at) => `朝${at % 50}だ。\n`).join('');
        await expect(packed('text.zip', Buffer.from(lines))).resolves.not.toHaveProperty('refused');
        await expect(packed('bomb.zip', Buffer.alloc(1_100_000))).resolves.toHaveProperty(
            'refused'
        );
    });
});

const collect = async (files: ReturnType<typeof readBatch>) => {
    const all = [];
    for await (const file of files) {
        all.push(file);
    }

    return all;
};

describe('readBatch', () => {
    it('reads the chosen files of a plan again', async ({ dir }) => {
        await writeFiles(dir, { 'Show/春/1.txt': '朝', '2.txt': '昼' });
        const zip = await writeZip(path.join(dir, 'a.zip'), { '4.txt': '雪' });
        const selection = [path.join(dir, 'Show'), path.join(dir, '2.txt'), zip];
        const { files } = await planBatch(selection);
        const chosen = files.filter(({ title }) => title !== '2');

        await expect(collect(readBatch(selection, chosen))).resolves.toEqual([
            {
                id: files.find(({ title }) => title === '4')?.id,
                title: '4',
                group: 'a',
                input: { fileName: '4.txt', content: Buffer.from('雪') }
            },
            {
                id: files.find(({ title }) => title === '1')?.id,
                title: '1',
                group: 'Show',
                input: { fileName: '1.txt', content: Buffer.from('朝') }
            }
        ]);
    });

    it('says when a file is not what the learner saw', async ({ dir }) => {
        await writeFiles(dir, { '1.txt': '朝', '2.txt': '昼' });
        const { files } = await planBatch([dir]);
        await writeFile(path.join(dir, '1.txt'), '夜');
        await rm(path.join(dir, '2.txt'));

        await expect(
            collect(readBatch([dir], [...files, { id: 'none', hash: '' }]))
        ).resolves.toEqual([
            { id: files[0]?.id, code: 'source.changed' },
            { id: files[1]?.id, code: 'source.unreadable' },
            { id: 'none', code: 'source.unreadable' }
        ]);
    });

    it('fails when the selection grew over a limit', async ({ dir }) => {
        await writeFiles(dir, { '1.txt': '朝' });
        const { files } = await planBatch([dir]);
        await truncate(path.join(dir, '1.txt'), SOURCE_FILE_MAX_BYTES + 1);

        await expect(collect(readBatch([dir], files))).rejects.toThrow('source.changed');
    });
});
