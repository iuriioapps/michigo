import { defineConfig } from 'vitest/config';

// Compares the packaged app with the screenshot baselines (`pnpm test:visual`, after a package build).
export default defineConfig({
    test: {
        name: 'visual',
        include: ['e2e/**/*.visual.ts'],
        fileParallelism: false,
        environment: 'node',
        testTimeout: 60_000,
        hookTimeout: 60_000
    }
});
