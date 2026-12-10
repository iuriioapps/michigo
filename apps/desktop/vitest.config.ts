import { defineProject, mergeConfig } from 'vitest/config';

import node from '../../vitest.node';

// Main-process tests run in Node; the renderer tests run in Chromium (vitest.renderer.config.ts).
// Deliberately separate from vite.config.ts: importing that would pull in
// vite-plugin-electron and try to launch Electron during the test run.
export default mergeConfig(
    node,
    defineProject({ test: { include: ['electron/**/*.test.ts', 'shared/**/*.test.ts'] } })
);
