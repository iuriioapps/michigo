import type * as fs from 'node:fs/promises';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { zstdCompressSync } from 'node:zlib';

import { describe, expect, it as base, vi } from 'vitest';

import { installDictionary, removeLeftovers } from './install';
import { type TarEntry, tar } from './test/tar';

// The real one, until a test makes it fail as a full disk or Windows does.
vi.mock('node:fs/promises', async importOriginal => {
    const actual = await importOriginal<typeof fs>();

    return { ...actual, rename: vi.fn<typeof rename>(actual.rename) };
});

const systemError = (code: string) => Object.assign(new Error(code), { code, syscall: 'rename' });

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dir', async ({}, { onCleanup }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-install-'));
    onCleanup(() => rm(dir, { recursive: true, force: true }));

    return dir;
});

const good: TarEntry[] = [
    { name: './', type: '5' },
    { name: './empty.bin' },
    { name: './license/', type: '5' },
    { name: './license/BSD', data: Buffer.from('license') },
    { name: './matrix.mtx', data: Buffer.alloc(300_000, 7) },
    { name: './unk.bin', data: Buffer.alloc(512, 8) }
];

/** Installs the archive as the build `new` beside an older one. */
async function install(dir: string, archive: Buffer, signal?: AbortSignal) {
    const root = path.join(dir, 'tokenizer');
    await mkdir(path.join(root, 'old'), { recursive: true });
    await writeFile(path.join(root, 'old/dict.words'), 'old');
    // What a killed app leaves.
    await mkdir(path.join(root, 'tmp-1'));
    await writeFile(path.join(dir, 'a.tar.zst'), archive);
    const done = installDictionary({
        archive: path.join(dir, 'a.tar.zst'),
        root,
        name: 'new',
        signal
    });

    return done.then(
        async () => ({ code: undefined, folders: await readdir(root), root }),
        async (error: unknown) => ({
            code: error instanceof Error ? error.message : '',
            folders: await readdir(root),
            root
        })
    );
}

describe('installDictionary', () => {
    it('unpacks the build and deletes the older ones', async ({ dir }) => {
        const { code, folders, root } = await install(dir, zstdCompressSync(tar(good)));

        expect({ code, folders }).toEqual({ code: undefined, folders: ['new'] });
        const files = await readdir(path.join(root, 'new'));
        expect(files.toSorted()).toEqual(['empty.bin', 'license', 'matrix.mtx', 'unk.bin']);
        await expect(readFile(path.join(root, 'new/matrix.mtx'))).resolves.toEqual(
            Buffer.alloc(300_000, 7)
        );
        await expect(readFile(path.join(root, 'new/unk.bin'))).resolves.toHaveLength(512);
        await expect(readFile(path.join(root, 'new/license/BSD'), 'utf8')).resolves.toBe('license');
    });

    it('replaces a broken folder of the same build', async ({ dir }) => {
        await mkdir(path.join(dir, 'tokenizer/new'), { recursive: true });
        await writeFile(path.join(dir, 'tokenizer/new/broken'), '');

        const { root } = await install(dir, zstdCompressSync(tar(good)));

        await expect(readdir(path.join(root, 'new'))).resolves.not.toContain('broken');
    });

    it.each<[string, TarEntry]>([
        ['a parent folder', { name: '../evil.bin' }],
        ['a parent folder inside', { name: './license/../../evil.bin' }],
        ['an absolute path', { name: '/evil.bin' }],
        ['a Windows path', { name: String.raw`..\evil.bin` }],
        ['a drive', { name: 'c:evil.bin' }],
        ['a symbolic link', { name: './evil', type: '2' }],
        ['a hard link', { name: './evil', type: '1' }],
        ['an extended header', { name: './evil', type: 'x', data: Buffer.from('path=x') }],
        ['a wrong checksum', { name: './evil', checksum: 1 }]
    ])('refuses %s and keeps the older build', async (_name, entry) => {
        const dir = await mkdtemp(path.join(tmpdir(), 'michigo-install-'));
        const result = await install(dir, zstdCompressSync(tar([...good, entry])));
        const outside = await readdir(dir);
        await rm(dir, { recursive: true, force: true });

        expect(result).toMatchObject({ code: 'tokenizer.badArchive', folders: ['old'] });
        expect(outside.toSorted()).toEqual(['a.tar.zst', 'tokenizer']);
    });

    it.each([
        ['a file that ends too soon', zstdCompressSync(tar(good).subarray(0, 100_000))],
        ['a compressed stream that ends too soon', zstdCompressSync(tar(good)).subarray(0, 60)],
        ['another format', Buffer.from('not an archive')],
        ['nothing', Buffer.alloc(0)]
    ])('refuses %s', async (_name, archive) => {
        const dir = await mkdtemp(path.join(tmpdir(), 'michigo-install-'));
        const result = await install(dir, archive);
        await rm(dir, { recursive: true, force: true });

        expect(result).toMatchObject({ code: 'tokenizer.badArchive', folders: ['old'] });
    });

    it('puts the folder of the same build back when the new one cannot take its place', async ({
        dir
    }) => {
        const target = path.join(dir, 'tokenizer/new');
        await mkdir(target, { recursive: true });
        await writeFile(path.join(target, 'dict.words'), 'works');
        const { rename: real } = await vi.importActual<typeof fs>('node:fs/promises');
        vi.mocked(rename).mockImplementationOnce(real).mockRejectedValueOnce(systemError('EROFS'));

        const result = await install(dir, zstdCompressSync(tar(good)));

        expect(result).toMatchObject({ code: 'download.notSaved', folders: ['new', 'old'] });
        await expect(readFile(path.join(target, 'dict.words'), 'utf8')).resolves.toBe('works');
    });

    it('removes only leftovers, also where nothing was installed', async ({ dir }) => {
        await mkdir(path.join(dir, 'tmp-1/deep'), { recursive: true });
        await mkdir(path.join(dir, 'build'));

        await removeLeftovers(dir);
        await removeLeftovers(path.join(dir, 'missing'));

        await expect(readdir(dir)).resolves.toEqual(['build']);
    });

    it('waits for a file that Windows holds open', async ({ dir }) => {
        vi.mocked(rename).mockRejectedValueOnce(systemError('EPERM'));

        const result = await install(dir, zstdCompressSync(tar(good)));

        expect(result).toMatchObject({ code: undefined, folders: ['new'] });
    });

    it.each([
        ['ENOSPC', 'download.noSpace'],
        ['EROFS', 'download.notSaved']
    ])('keeps the older build after %s', async (code, expected) => {
        const dir = await mkdtemp(path.join(tmpdir(), 'michigo-install-'));
        vi.mocked(rename).mockRejectedValueOnce(systemError(code));
        const result = await install(dir, zstdCompressSync(tar(good)));
        await rm(dir, { recursive: true, force: true });

        expect(result).toMatchObject({ code: expected, folders: ['old'] });
    });

    it('stops with the reason of an abort', async ({ dir }) => {
        const reason = new Error('quit');

        const result = await install(dir, zstdCompressSync(tar(good)), AbortSignal.abort(reason));

        expect(result).toMatchObject({ code: 'quit', folders: ['old'] });
    });
});
