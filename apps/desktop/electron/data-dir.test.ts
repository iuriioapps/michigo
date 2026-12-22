import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { resolveDataDir } from './data-dir';

describe('resolveDataDir', () => {
    it.each([undefined, ''])('keeps the folders of the system for %o', override => {
        expect(resolveDataDir(override, '/system/Michigo')).toEqual({
            dataDir: '/system/Michigo',
            logsDir: undefined
        });
    });

    it('moves the data and the logs, and makes the path absolute', () => {
        const dataDir = path.resolve('somewhere');

        expect(resolveDataDir('somewhere', '/system/Michigo')).toEqual({
            dataDir,
            logsDir: path.join(dataDir, 'logs')
        });
    });
});
