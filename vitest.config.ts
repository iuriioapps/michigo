import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        // Each workspace supplies its own config where it needs one (the desktop
        // renderer runs in Chromium); the rest run with Vitest defaults.
        projects: [
            'packages/*',
            'apps/*',
            'apps/desktop/vitest.renderer.config.ts',
            'apps/desktop/vitest.storybook.config.ts'
        ],
        // Reported, not enforced: thresholds wait until there is real domain code.
        coverage: {
            provider: 'v8',
            include: [
                'packages/*/src/**',
                'apps/*/src/**',
                'apps/desktop/electron/**',
                'apps/desktop/shared/**'
            ],
            exclude: [
                '**/*.test.{ts,tsx}',
                '**/*.stories.tsx',
                '**/*.json',
                '**/routeTree.gen.ts',
                '**/test/**',
                // Fixture data stands in for main until each feature; it is not code to cover.
                '**/src/fake/**'
            ]
        }
    }
});
