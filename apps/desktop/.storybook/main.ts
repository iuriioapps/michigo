import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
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
    // react-docgen-typescript needs the classic TypeScript API, which TypeScript 7 does not have.
    typescript: { reactDocgen: 'react-docgen' }
};

export default config;
