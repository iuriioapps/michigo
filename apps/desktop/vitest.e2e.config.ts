import { defineConfig } from 'vitest/config';

// Drives the built app (`pnpm build` first), so it stays out of the `pnpm test` projects.
export default defineConfig({
    test: {
        name: 'e2e',
        include: ['e2e/**/*.e2e.ts'],
        globalSetup: ['e2e/global-setup.ts'],
        // One file at a time: each launches its own Electron, and on a 2-core runner the second
        // app left the first window without a frame, so its first capture failed.
        fileParallelism: false,
        environment: 'node',
        testTimeout: 60_000,
        hookTimeout: 60_000
    }
});
