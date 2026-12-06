import { defineProject } from 'vitest/config';

// Main-process tests run in Node; the renderer tests run in Chromium (vitest.renderer.config.ts).
// Deliberately separate from vite.config.ts: importing that would pull in
// vite-plugin-electron and try to launch Electron during the test run.
export default defineProject({
    test: {
        include: ['electron/**/*.test.ts', 'shared/**/*.test.ts'],
        // Node 24 has no Temporal; Electron 45 does, so only tests load the polyfill.
        setupFiles: ['temporal-polyfill/global'],
        env: { TZ: 'UTC' }
    }
});
