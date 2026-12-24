import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { expect, it as base } from 'vitest';

import { openDatabase } from '../open';
import { createStores } from '../stores';
import { dataDir as dataDirFixture } from '../test/fixtures';
import { createSnapshotStore } from './store';

const it = base.extend('dataDir', dataDirFixture);

it('copies the database before an import, and names the copy after it', async ({ dataDir }) => {
    using db = await openDatabase({ dataDir, now: () => 0 });
    const { projects, snapshots } = createStores(db, () => 0);
    await projects.create({ name: 'Starfall' });

    await snapshots.create('import');
    await projects.create({ name: 'Moonrise' });

    const backups = path.join(dataDir, 'backups');
    const name = 'michigo-1970-01-01T00-00-00.000Z-import.db';
    await expect(readdir(backups)).resolves.toEqual([name]);
    using copy = new DatabaseSync(path.join(backups, name));
    expect(copy.prepare('SELECT name FROM projects').all()).toEqual([{ name: 'Starfall' }]);
});

it('makes two Snapshots that are asked for at once', async ({ dataDir }) => {
    let time = 0;
    using db = await openDatabase({ dataDir, now: () => 0 });
    const { snapshots } = createStores(db, () => (time += 1));

    await Promise.all([snapshots.create('import'), snapshots.create('import')]);

    await expect(readdir(path.join(dataDir, 'backups'))).resolves.toHaveLength(2);
});

it('takes none of a database in memory, which has no folder', async () => {
    using db = new DatabaseSync(':memory:');

    await expect(createSnapshotStore(db, () => 0).create('import')).resolves.toBeUndefined();
});
