import { createLogger } from '@michigo/log';

/**
 * The main and renderer loggers, writing parsed lines to `lines` instead of a file.
 * It fits `createRpcContext` as the `log` argument.
 */
export function captureLogs() {
    const lines: Record<string, unknown>[] = [];
    const logger = (process: 'main' | 'renderer') =>
        createLogger({
            process,
            write: line => {
                const parsed: Record<string, unknown> = JSON.parse(line);
                lines.push(parsed);
            },
            dataDir: '/data',
            homeDir: '/home/learner'
        });

    return { lines, main: logger('main'), renderer: logger('renderer') };
}
