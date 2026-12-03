import { defineProject } from 'vitest/config';

export default defineProject({
    // Node 24 has no Temporal; Electron 45, where the logger runs, does.
    test: { setupFiles: ['temporal-polyfill/global'] }
});
