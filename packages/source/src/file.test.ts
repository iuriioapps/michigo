import type { PathLike } from 'node:fs';
import type * as Files from 'node:fs/promises';
import {
    lstat,
    mkdir,
    mkdtemp,
    realpath,
    rm,
    symlink,
    truncate,
    unlink,
    writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { SOURCE_TITLE_MAX_LENGTH } from '@michigo/core/schemas';
import { describe, expect, it as base, vi } from 'vitest';

import { SOURCE_FILE_MAX_BYTES, readSourceFile } from './file';

vi.mock(import('node:fs/promises'), { spy: true });

/** Changes the file between the first look at it and its reading. */
const afterLook = (change: (file: PathLike) => Promise<void>) => {
    vi.mocked(lstat).mockImplementationOnce(async file => {
        const { lstat: look } = await vi.importActual<typeof Files>('node:fs/promises');
        const stats = await look(file);
        await change(file);

        return stats;
    });
};

// A fresh folder per test, removed after it.
// oxlint-disable-next-line no-empty-pattern -- Vitest reads the fixtures a fixture needs from this pattern.
const it = base.extend('dir', async ({}, { onCleanup }) => {
    const dir = await realpath(await mkdtemp(path.join(tmpdir(), 'michigo-source-')));
    onCleanup(() => rm(dir, { recursive: true, force: true }));

    return dir;
});

describe('readSourceFile', () => {
    it('reads the bytes unchanged and names the Source after the file', async ({ dir }) => {
        const file = path.join(dir, '朝の市場.v2.TXT');
        await writeFile(file, Buffer.from('92a98cbe', 'hex'));

        const { title, input } = await readSourceFile(file);

        expect(title).toBe('朝の市場.v2');
        expect(input.fileName).toBe('朝の市場.v2.TXT');
        expect(Buffer.from(input.content)).toEqual(Buffer.from('92a98cbe', 'hex'));
    });

    it.each([
        ['ガラス'.normalize('NFD'), 'ガラス'],
        [' 朝 ', '朝'],
        ['\u3000', '.txt'],
        [' '.repeat(210), '.txt'],
        [`${'a'.repeat(199)}𠮷`, 'a'.repeat(199)]
    ])('makes the title of a file named "%s" readable', async (name, title) => {
        const dir = await mkdtemp(path.join(tmpdir(), 'michigo-source-'));
        const file = path.join(dir, `${name}.txt`);
        await writeFile(file, '');

        await expect(readSourceFile(file)).resolves.toMatchObject({ title });
        await rm(dir, { recursive: true });
    });

    it('cuts a long title, but not through a character', async ({ dir }) => {
        const file = path.join(dir, `a${'𠮷'.repeat(60)}${'b'.repeat(8)}.txt`);
        await writeFile(file, '');

        const { title } = await readSourceFile(file);

        expect(title.length).toBeLessThanOrEqual(SOURCE_TITLE_MAX_LENGTH);
        expect(title.isWellFormed()).toBe(true);
    });

    it('refuses a file over the limit without reading it', async ({ dir }) => {
        const file = path.join(dir, 'large.txt');
        await writeFile(file, '');
        await truncate(file, SOURCE_FILE_MAX_BYTES + 1);

        await expect(readSourceFile(file)).rejects.toThrow('source.fileTooLarge');
    });

    it('stops at the limit when the file grows', async ({ dir }) => {
        const file = path.join(dir, 'growing.txt');
        await writeFile(file, '');
        afterLook(grown => truncate(grown, SOURCE_FILE_MAX_BYTES + 1));

        await expect(readSourceFile(file)).rejects.toThrow('source.fileTooLarge');
        await truncate(file, SOURCE_FILE_MAX_BYTES);
        await expect(readSourceFile(file)).resolves.toMatchObject({ title: 'growing' });
    });

    it('refuses what is no file of text', async ({ dir }) => {
        const folder = path.join(dir, 'folder.txt');
        await mkdir(folder);

        await expect(readSourceFile(folder)).rejects.toThrow('source.unreadable');
        await expect(readSourceFile(path.join(dir, 'gone.txt'))).rejects.toThrow(
            'source.unreadable'
        );
        await writeFile(path.join(dir, 'real.txt'), '');
        await expect(readSourceFile(`${dir}${path.sep}.${path.sep}real.txt`)).rejects.toThrow(
            'source.unreadable'
        );
        await expect(readSourceFile(path.join(dir, 'real.pdf'))).rejects.toThrow('source.format');
    });

    // Windows lets only an administrator make a link.
    it.skipIf(process.platform === 'win32')('does not follow a link', async ({ dir }) => {
        const real = path.join(dir, 'real.txt');
        const link = path.join(dir, 'link.txt');
        await writeFile(real, '朝');
        await symlink(real, link);

        await expect(readSourceFile(link)).rejects.toThrow('source.unreadable');

        afterLook(async file => {
            await unlink(file);
            await symlink(link, file);
        });
        await expect(readSourceFile(real)).rejects.toThrow('source.unreadable');
    });

    it.each(['real.txt', '\\\\server\\share\\real.txt', ''])(
        'refuses the path "%s"',
        async file => {
            vi.mocked(lstat).mockClear();

            await expect(readSourceFile(file)).rejects.toThrow('source.unreadable');
            // Even a look would connect to the server.
            expect(lstat).not.toHaveBeenCalled();
        }
    );
});
