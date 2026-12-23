import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        // Each workspace supplies its own config where it needs one (the desktop
        // renderer runs in Chromium); the rest run with Vitest defaults.
        projects: [
            'packages/*',
            'scripts',
            'apps/*',
            'apps/desktop/vitest.renderer.config.ts',
            'apps/desktop/vitest.storybook.config.ts'
        ],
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
                '**/src/fake/**',
                '**/fixtures/**'
            ],
            // The domain packages are where v1 logic lands, so every file there must stay tested.
            // The app is not gated: its renderer is checked by stories, screen rows and e2e too.
            thresholds: {
                'packages/*/src/**': { lines: 90, branches: 85, perFile: true }
            }
        }
    }
});
