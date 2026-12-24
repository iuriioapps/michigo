import { defineProject } from 'vitest/config';

/**
 * The base of every Node test project: each `packages/*` and the desktop main-process tests
 * merge it. Projects that the root config finds by glob inherit nothing from it, so this
 * file is how they share settings.
 */
export default defineProject({
    test: {
        // Node 24 has no Temporal; Electron 45, where this code runs, does.
        setupFiles: ['temporal-polyfill/global'],
        env: { TZ: 'UTC' },
        // A storage test commits dozens of times, and each takes up to 100 ms on the Windows runner.
        testTimeout: 20_000,
        expect: { poll: { timeout: 10_000 } },
        // Undo every spy, stubbed env value and stubbed global after each test.
        restoreMocks: true,
        unstubEnvs: true,
        unstubGlobals: true
    }
});
