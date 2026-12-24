import path from 'node:path';

/**
 * The one folder that holds the learner's data. `MICHIGO_DATA_DIR` overrides it and takes the
 * log folder with it, so a test or a second copy of the app touches nothing of the first.
 */
export function resolveDataDir(
    override: string | undefined,
    userData: string
): { dataDir: string; logsDir: string | undefined } {
    if (override === undefined || override === '') {
        return { dataDir: userData, logsDir: undefined };
    }
    const dataDir = path.resolve(override);

    return { dataDir, logsDir: path.join(dataDir, 'logs') };
}
