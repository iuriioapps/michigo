import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { describe, expect, it as base, onTestFinished, vi } from 'vitest';

import { type OpenOptions, openDatabase } from './open';
import { history, dataDir as dataDirFixture } from './test/fixtures';

const it = base.extend('dataDir', dataDirFixture);

const now = () => Date.UTC(2026, 11, 22, 9, 30);

async function open(options: Partial<OpenOptions> & { dataDir: string }): Promise<DatabaseSync> {
    const db = await openDatabase({ now, busyTimeoutMs: 20, ...options });
    onTestFinished(() => {
        if (db.isOpen) {
            db.close();
        }
    });

    return db;
}

const versionOf = (db: DatabaseSync) => db.prepare('PRAGMA user_version').get()?.['user_version'];

describe('openDatabase', () => {
    it('creates a new database at the last version, with no Snapshot and no progress', async ({
        dataDir
    }) => {
        const onMigrating = vi.fn<NonNullable<OpenOptions['onMigrating']>>();
        const db = await open({
            dataDir: path.join(dataDir, 'new'),
            migrations: history,
            onMigrating
        });

        expect(versionOf(db)).toBe(2);
        expect(db.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' });
        expect(await readdir(path.join(dataDir, 'new'))).not.toContain('backups');
        expect(onMigrating).not.toHaveBeenCalled();
    });

    it('takes a Snapshot of an older database and migrates it forward', async ({ dataDir }) => {
        const onMigrating = vi.fn<NonNullable<OpenOptions['onMigrating']>>();
        (await open({ dataDir, migrations: history.slice(0, 1) })).close();

        const db = await open({ dataDir, migrations: history, onMigrating });

        expect(versionOf(db)).toBe(2);
        expect(db.prepare('SELECT * FROM notes').all()).toEqual([{ body: 'kept', stars: 3 }]);
        expect(onMigrating.mock.calls).toEqual([[{ done: 0, total: 1 }], [{ done: 1, total: 1 }]]);

        const backups = path.join(dataDir, 'backups');
        expect(await readdir(backups)).toEqual(['michigo-2026-12-22T09-30-00.000Z.db']);
        const snapshot = new DatabaseSync(
            path.join(backups, 'michigo-2026-12-22T09-30-00.000Z.db')
        );
        onTestFinished(() => {
            snapshot.close();
        });
        expect(versionOf(snapshot)).toBe(1);
        expect(snapshot.prepare('SELECT * FROM notes').all()).toEqual([{ body: 'kept' }]);
    });

    it('takes no Snapshot when the schema is current', async ({ dataDir }) => {
        (await open({ dataDir, migrations: history })).close();
        await open({ dataDir, migrations: history });

        expect(await readdir(dataDir)).not.toContain('backups');
    });

    it('keeps the old version and data when a migration fails', async ({ dataDir }) => {
        const broken = {
            version: 2,
            up(db: DatabaseSync) {
                db.exec('DELETE FROM notes; CREATE TABLE notes (again TEXT)');
            }
        };
        (await open({ dataDir, migrations: history.slice(0, 1) })).close();

        await expect(
            open({ dataDir, migrations: [...history.slice(0, 1), broken] })
        ).rejects.toThrow('already exists');
        // The Snapshot of unchanged data went too, so retries do not fill the disk.
        expect(await readdir(path.join(dataDir, 'backups'))).toEqual([]);

        const db = await open({ dataDir, migrations: history.slice(0, 1) });
        expect(versionOf(db)).toBe(1);
        expect(db.prepare('SELECT body FROM notes').all()).toEqual([{ body: 'kept' }]);
    });

    it('keeps the Snapshot when an earlier migration already changed the data', async ({
        dataDir
    }) => {
        const broken = {
            version: 3,
            up(db: DatabaseSync) {
                db.exec('CREATE TABLE notes (again TEXT)');
            }
        };
        (await open({ dataDir, migrations: history.slice(0, 1) })).close();

        await expect(open({ dataDir, migrations: [...history, broken] })).rejects.toThrow(
            'already exists'
        );

        expect(await readdir(path.join(dataDir, 'backups'))).toHaveLength(1);
    });

    it('does not migrate when the Snapshot cannot be written', async ({ dataDir }) => {
        (await open({ dataDir, migrations: history.slice(0, 1) })).close();
        // A file in the place of the folder.
        await writeFile(path.join(dataDir, 'backups'), '');

        await expect(open({ dataDir, migrations: history })).rejects.toThrow('EEXIST');

        expect(versionOf(await open({ dataDir, migrations: history.slice(0, 1) }))).toBe(1);
    });

    it('leaves no partial Snapshot behind', async ({ dataDir }) => {
        (await open({ dataDir, migrations: history.slice(0, 1) })).close();
        const backups = path.join(dataDir, 'backups');
        // A folder in the place of the finished file makes the rename fail.
        await mkdir(path.join(backups, 'michigo-2026-12-22T09-30-00.000Z.db', 'x'), {
            recursive: true
        });

        await expect(open({ dataDir, migrations: history })).rejects.toThrow('rename');

        expect(await readdir(backups)).toEqual(['michigo-2026-12-22T09-30-00.000Z.db']);
    });

    it('refuses a newer database and changes no byte of it', async ({ dataDir }) => {
        (await open({ dataDir, migrations: history })).close();
        const file = path.join(dataDir, 'michigo.db');
        const before = await readFile(file);

        await expect(open({ dataDir, migrations: history.slice(0, 1) })).rejects.toThrow(
            'storage.newer'
        );

        expect((await readFile(file)).equals(before)).toBe(true);
        expect(await readdir(dataDir)).toEqual(['michigo.db']);
    });

    it('refuses a database that another connection holds, and opens it once it is free', async ({
        dataDir
    }) => {
        const holder = await open({ dataDir });

        await expect(open({ dataDir })).rejects.toThrow('storage.inUse');

        holder.close();
        await expect(open({ dataDir })).resolves.toBeInstanceOf(DatabaseSync);
    });
});
