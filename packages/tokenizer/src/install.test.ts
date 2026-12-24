import type * as fs from 'node:fs/promises';
import {
    mkdir,
    mkdtemp,
    open,
    readFile,
    readdir,
    rename,
    rm,
    stat,
    writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { zstdCompressSync } from 'node:zlib';

import { type TarEntry, packTar } from 'modern-tar';
import { describe, expect, it as base, vi } from 'vitest';

import { installDictionary, removeLeftovers } from './install';

// The real one, until a test makes it fail as a full disk or Windows does.
vi.mock('node:fs/promises', async importOriginal => {
    const actual = await importOriginal<typeof fs>();

    return {
        ...actual,
        open: vi.fn<typeof open>(actual.open),
        rename: vi.fn<typeof rename>(actual.rename)
    };
});

const systemError = (code: string) => Object.assign(new Error(code), { code, syscall: 'rename' });

// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dir', async ({}, { onCleanup }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-install-'));
    onCleanup(() => rm(dir, { recursive: true, force: true }));

    return dir;
});

const file = (name: string, body = Buffer.alloc(0)): TarEntry => ({
    header: { name, size: body.length },
    body
});
const good: TarEntry[] = [
    { header: { name: './', size: 0, type: 'directory' } },
    file('./empty.bin'),
    { header: { name: './license/', size: 0, type: 'directory' } },
    file('./license/BSD', Buffer.from('license')),
    file('./matrix.mtx', Buffer.alloc(300_000, 7)),
    file('./unk.bin', Buffer.alloc(512, 8))
];
const goodArchive = await packTar(good);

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
        const { code, folders, root } = await install(dir, zstdCompressSync(goodArchive));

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

        const { root } = await install(dir, zstdCompressSync(goodArchive));

        await expect(readdir(path.join(root, 'new'))).resolves.not.toContain('broken');
    });

    it.each<[string, TarEntry]>([
        ['a parent folder', file('../evil.bin')],
        ['a parent folder inside', file('./license/../../evil.bin')],
        ['a Windows path', file(String.raw`..\evil.bin`)],
        [
            'a symbolic link',
            { header: { name: './evil', size: 0, type: 'symlink', linkname: 'unk.bin' } }
        ],
        ['a hard link', { header: { name: './evil', size: 0, type: 'link', linkname: 'unk.bin' } }]
    ])('refuses %s and keeps the older build', async (_name, entry) => {
        const dir = await mkdtemp(path.join(tmpdir(), 'michigo-install-'));
        const result = await install(dir, zstdCompressSync(await packTar([...good, entry])));
        const outside = await readdir(dir);
        await rm(dir, { recursive: true, force: true });

        expect(result).toMatchObject({ code: 'tokenizer.badArchive', folders: ['old'] });
        expect(outside.toSorted()).toEqual(['a.tar.zst', 'tokenizer']);
    });

    it.each([
        ['a file that ends too soon', zstdCompressSync(goodArchive.subarray(0, 100_000))],
        ['a compressed stream that ends too soon', zstdCompressSync(goodArchive).subarray(0, 60)],
        ['a wrong checksum', zstdCompressSync(Buffer.from(goodArchive).fill('x', 0, 1))],
        ['another format', Buffer.from('not an archive')],
        ['nothing', Buffer.alloc(0)]
    ])('refuses %s', async (_name, archive) => {
        const dir = await mkdtemp(path.join(tmpdir(), 'michigo-install-'));
        const result = await install(dir, archive);
        await rm(dir, { recursive: true, force: true });

        expect(result).toMatchObject({ code: 'tokenizer.badArchive', folders: ['old'] });
    });

    it('removes only leftovers, also where nothing was installed', async ({ dir }) => {
        await mkdir(path.join(dir, 'tmp-1/deep'), { recursive: true });
        await mkdir(path.join(dir, 'build'));

        await removeLeftovers(dir);
        await removeLeftovers(path.join(dir, 'missing'));

        await expect(readdir(dir)).resolves.toEqual(['build']);
    });

    it('does not use the dates of the archive, which a FAT disk can refuse', async ({ dir }) => {
        const [folder, entry] = [good[0]!, file('./dict.words')];
        const old = { ...entry, header: { ...entry.header, mtime: new Date(0) } };

        const { root } = await install(dir, zstdCompressSync(await packTar([folder, old])));

        const { mtimeMs } = await stat(path.join(root, 'new/dict.words'));
        expect(mtimeMs).toBeGreaterThan(0);
    });

    it('waits for a file that Windows holds open', async ({ dir }) => {
        vi.mocked(open).mockRejectedValueOnce(systemError('EBUSY'));
        vi.mocked(rename).mockRejectedValueOnce(systemError('EPERM'));

        const result = await install(dir, zstdCompressSync(goodArchive));

        expect(result).toMatchObject({ code: undefined, folders: ['new'] });
    });

    it.each([
        ['ENOSPC', 'download.noSpace'],
        ['EROFS', 'download.notSaved']
    ])('keeps the older build after %s', async (code, expected) => {
        const dir = await mkdtemp(path.join(tmpdir(), 'michigo-install-'));
        vi.mocked(rename).mockRejectedValueOnce(systemError(code));
        const result = await install(dir, zstdCompressSync(goodArchive));
        await rm(dir, { recursive: true, force: true });

        expect(result).toMatchObject({ code: expected, folders: ['old'] });
    });

    it('reports the unpacked bytes, and stops in the middle on an abort', async ({ dir }) => {
        const controller = new AbortController();
        const reason = new Error('quit');
        const archive = path.join(dir, 'a.tar.zst');
        const root = path.join(dir, 'root');
        await writeFile(archive, zstdCompressSync(goodArchive));
        const seen: number[] = [];

        const done = installDictionary({
            archive,
            root,
            name: 'new',
            signal: controller.signal,
            onProgress(bytes) {
                seen.push(bytes);
                controller.abort(reason);
            }
        });

        await expect(done).rejects.toBe(reason);
        expect(seen[0]).toBeGreaterThan(0);
        expect(seen.at(-1)).toBeLessThan(goodArchive.length);
        await expect(readdir(root)).resolves.toEqual([]);
    });

    it('stops with the reason of an abort', async ({ dir }) => {
        const reason = new Error('quit');

        const result = await install(dir, zstdCompressSync(goodArchive), AbortSignal.abort(reason));

        expect(result).toMatchObject({ code: 'quit', folders: ['old'] });
    });
});
