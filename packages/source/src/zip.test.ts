import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it as base, vi } from 'vitest';
import { ZipFile } from 'yauzl';

import { centralRecord, renamed, writeZip } from './test/zip';
import { ARCHIVE_MAX_ENTRIES, openZip } from './zip';

// A fresh folder per test, removed after it.
// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dir', async ({}, { onCleanup }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'michigo-zip-'));
    onCleanup(() => rm(dir, { recursive: true, force: true }));

    return dir;
});

const claim = (at: number, value: number) => (bytes: Buffer) => {
    bytes.writeUInt32LE(value, centralRecord(bytes) + at);

    return bytes;
};

const paths = async (file: string) => {
    using zip = await openZip(file);

    return zip.files.map(entry => entry.path);
};

describe('openZip', () => {
    it('lists the files with their sizes and unpacks each one', async ({ dir }) => {
        const text = '朝だ。'.repeat(100);
        const file = await writeZip(path.join(dir, 'a.zip'), { '季節/': '', '季節/朝.txt': text });
        using zip = await openZip(file);

        expect(zip.files).toMatchObject([{ path: '季節/朝.txt', size: 900, encrypted: false }]);
        expect(zip.files[0]?.packedSize).toBeLessThan(100);
        expect(Buffer.from((await zip.files[0]?.read()) ?? []).toString()).toBe(text);
    });

    it('reads the names that Japanese Windows writes', async ({ dir }) => {
        // 朝表 in Shift_JIS. The second byte of 表 is a backslash.
        const names = renamed('abcd.txt', Buffer.from('92a9955c2e747874', 'hex'));

        await expect(
            paths(await writeZip(path.join(dir, 'a.zip'), { 'abcd.txt': '' }, names))
        ).resolves.toEqual(['朝表.txt']);
    });

    it.for([
        ['a_b.txt', String.raw`a\b.txt`, 'a/b.txt'],
        ['__a.txt', './a.txt', 'a.txt']
    ])('reads the name %s, written as %s', async ([name = '', written = '', read], { dir }) => {
        const file = path.join(dir, 'a.zip');
        await writeZip(file, { [name]: '' }, renamed(name, written));

        await expect(paths(file)).resolves.toEqual([read]);
    });

    it.for<[string, Record<string, string>, (bytes: Buffer) => Uint8Array]>([
        ['leads out of it', { '__/a.txt': '' }, renamed('__/a.txt', '../a.txt')],
        ['leads out of it later', { 'a/__/b.txt': '' }, renamed('a/__/b.txt', 'a/../b.txt')],
        [
            'leads out with backslashes',
            { '___a.txt': '' },
            renamed('___a.txt', String.raw`..\a.txt`)
        ],
        ['starts at the root', { '_a.txt': '' }, renamed('_a.txt', '/a.txt')],
        ['starts with a drive', { 'C__a.txt': '' }, renamed('C__a.txt', 'C:/a.txt')],
        ['holds a NUL', { 'a_.txt': '' }, renamed('a_.txt', 'a\0.txt')],
        ['is in it twice', { 'a.txt': '', 'b.txt': '' }, renamed('b.txt', 'a.txt')],
        ['is too long', { [`${'a'.repeat(509)}.txt`]: '' }, bytes => bytes],
        ['is too deep', { [`${'a/'.repeat(16)}a.txt`]: '' }, bytes => bytes],
        // The packed size, which reaches past the end of the archive.
        ['names shared data', { 'a.txt': 'a' }, claim(20, 100_000)]
    ])('refuses an archive when a path %s', async ([, entries, damage], { dir }) => {
        const file = await writeZip(path.join(dir, 'a.zip'), entries, damage);

        await expect(openZip(file)).rejects.toThrow('source.archiveUnsafe');
    });

    it('refuses an archive with too many files before it lists them', async ({ dir }) => {
        const file = await writeZip(path.join(dir, 'a.zip'), { 'a.txt': '' }, bytes => {
            const end = bytes.indexOf(Buffer.from('504b0506', 'hex'));
            bytes.writeUInt16LE(ARCHIVE_MAX_ENTRIES + 1, end + 10);

            return bytes;
        });

        await expect(openZip(file)).rejects.toThrow('source.archiveTooManyFiles');
    });

    it('refuses what is no zip, and one with a damaged list', async ({ dir }) => {
        const file = path.join(dir, 'a.zip');
        await writeFile(file, '朝だ。');
        await expect(openZip(file)).rejects.toThrow('source.unreadable');

        await writeZip(file, { 'a.txt': '' }, claim(0, 0));
        await expect(openZip(file)).rejects.toThrow('source.unreadable');
    });

    it('stops a file that is larger than the archive claims', async ({ dir }) => {
        const bomb = Buffer.alloc(10_000_000);
        const file = await writeZip(path.join(dir, 'a.zip'), { 'a.txt': bomb }, claim(24, 1000));
        using zip = await openZip(file);

        expect(zip.files[0]?.size).toBe(1000);
        await expect(zip.files[0]?.read()).rejects.toThrow('source.unreadable');
    });

    it('tells an encrypted file, which it cannot unpack', async ({ dir }) => {
        const file = await writeZip(path.join(dir, 'a.zip'), { 'a.txt': 'a' }, bytes => {
            bytes.writeUInt16LE(1, centralRecord(bytes) + 8);

            return bytes;
        });
        using zip = await openZip(file);

        expect(zip.files[0]?.encrypted).toBe(true);
        await expect(zip.files[0]?.read()).rejects.toThrow('source.unreadable');
    });

    it('refuses content that is damaged', async ({ dir }) => {
        const file = await writeZip(path.join(dir, 'a.zip'), { 'a.txt': 'a' }, claim(16, 1));
        using zip = await openZip(file);

        await expect(zip.files[0]?.read()).rejects.toThrow('source.unreadable');
    });

    it('tells a link', async ({ dir }) => {
        const file = await writeZip(path.join(dir, 'a.zip'), { 'a.txt': 'b.txt' }, bytes => {
            const record = centralRecord(bytes);
            bytes.writeUInt16LE(0x03_14, record + 4);
            bytes.writeUInt32LE(0o120_777 * 0x1_00_00, record + 38);

            return bytes;
        });
        using zip = await openZip(file);

        expect(zip.files[0]?.link).toBe(true);
    });

    it('lists names that no encoding fits, and leaves out the packed folder', async ({ dir }) => {
        const file = await writeZip(
            path.join(dir, 'a.zip'),
            { '_/': '', 'ab.txt': '', 'cd.txt': '' },
            bytes => {
                renamed('_/', './')(bytes);
                renamed('ab.txt', Buffer.from('fdfd2e747874', 'hex'))(bytes);

                return renamed('cd.txt', Buffer.from('fefe2e747874', 'hex'))(bytes);
            }
        );

        await expect(paths(file)).resolves.toEqual(['\uFFFD\uFFFD.txt', '\uFFFD\uFFFD.txt']);
    });

    it('refuses files that share their data', async ({ dir }) => {
        const text = Buffer.from(Array.from({ length: 5000 }, (_, at) => (at * at * 31) % 251));
        const entries = Object.fromEntries(['a', 'b', 'c'].map(name => [`${name}.txt`, '']));
        const file = await writeZip(path.join(dir, 'a.zip'), { ...entries, d: text }, bytes => {
            const size = bytes.readUInt32LE(bytes.lastIndexOf(Buffer.from('504b0102', 'hex')) + 20);
            // Each record claims the packed data of the last one.
            for (
                let at = centralRecord(bytes);
                at !== -1;
                at = bytes.indexOf(Buffer.from('504b0102', 'hex'), at + 1)
            ) {
                bytes.writeUInt32LE(size, at + 20);
            }

            return bytes;
        });

        await expect(openZip(file)).rejects.toThrow('source.archiveUnsafe');
    });

    it('closes the file, also when it refuses the archive', async ({ dir }) => {
        const close = vi.spyOn(ZipFile.prototype, 'close');
        const good = await writeZip(path.join(dir, 'a.zip'), { 'a.txt': '' });
        const bad = await writeZip(path.join(dir, 'b.zip'), { '_a.txt': '' }, renamed('_a', '/a'));
        {
            using _ = await openZip(good);
            expect(close).not.toHaveBeenCalled();
        }
        expect(close).toHaveBeenCalledOnce();

        await expect(openZip(bad)).rejects.toThrow('source.archiveUnsafe');
        expect(close).toHaveBeenCalledTimes(2);
        close.mockRestore();
    });
});
