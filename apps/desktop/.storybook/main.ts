import { defineMain } from '@storybook/react-vite/node';

export default defineMain({
    stories: ['../src/**/*.stories.tsx'],
    addons: ['@storybook/addon-vitest', '@storybook/addon-a11y'],
    framework: '@storybook/react-vite',
    core: {
        // The app's vite.config.ts starts Electron and regenerates the route tree.
        builder: {
            name: '@storybook/builder-vite',
            options: { viteConfigPath: '.storybook/vite.config.ts' }
        },
        disableTelemetry: true
    },
    // No docgen: it only fills the Controls panel and autodocs, which Michigo does not use.
    // Server docgen needs the classic TypeScript API, which TypeScript 7 does not have, and
    // the Babel fallback is deprecated in Storybook 11.
    features: { docgenServer: false },
    typescript: { reactDocgen: false }
});
