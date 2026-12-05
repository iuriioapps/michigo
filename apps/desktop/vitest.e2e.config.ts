import { defineConfig } from 'vitest/config';

// Drives the built app (`pnpm build` first), so it stays out of the `pnpm test` projects.
export default defineConfig({
    test: {
        name: 'e2e',
        include: ['e2e/**/*.e2e.ts'],
        environment: 'node',
        testTimeout: 60_000,
        hookTimeout: 60_000
    }
});
