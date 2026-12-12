import { playwright } from '@vitest/browser-playwright';
import { defineProject, mergeConfig } from 'vitest/config';

import viteConfig from './.storybook/vite.config.js';

// Renderer tests run in Chromium, the engine Electron ships, with the app's CSS loaded.
export default mergeConfig(
    viteConfig,
    defineProject({
        test: {
            name: 'renderer',
            include: ['src/**/*.test.{ts,tsx}'],
            setupFiles: ['./src/test/setup.ts'],
            // Undo every spy, stubbed env value and stubbed global after each test.
            restoreMocks: true,
            unstubEnvs: true,
            unstubGlobals: true,
            browser: {
                enabled: true,
                headless: true,
                // Dates format in the local zone, so the text in tests must not depend on the machine.
                provider: playwright({ contextOptions: { timezoneId: 'UTC' } }),
                // The size of a new app window (electron/main.ts), so pages lay out as they ship.
                viewport: { width: 1100, height: 750 },
                instances: [{ browser: 'chromium' }]
            }
        }
    })
);
