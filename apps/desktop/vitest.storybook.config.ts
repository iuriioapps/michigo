import { fileURLToPath } from 'node:url';

import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import { defineProject, mergeConfig } from 'vitest/config';

import viteConfig from './.storybook/vite.config.js';

// Every story runs as a test in Chromium, with axe on the rendered story.
export default mergeConfig(
    viteConfig,
    defineProject({
        plugins: [
            storybookTest({ configDir: fileURLToPath(new URL('.storybook', import.meta.url)) })
        ],
        test: {
            name: 'storybook',
            // One story file at a time: parallel files share one page's main thread, so a long
            // task in one (axe on a large table) stalled the others' timers past the timeout (#434).
            maxWorkers: 1,
            browser: {
                enabled: true,
                headless: true,
                provider: playwright(),
                instances: [{ browser: 'chromium' }]
            }
        }
    })
);
