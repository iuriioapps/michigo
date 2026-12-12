import { URL, fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [react(), tailwindcss()],
    resolve: {
        alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) }
    },
    // Pre-bundled up front: found one at a time, each Base UI entry made Vite re-bundle in the
    // middle of a test run, which failed the files that were loading.
    optimizeDeps: {
        include: [
            'alert-dialog',
            'checkbox',
            'collapsible',
            'dialog',
            'field',
            'input',
            'menu',
            'meter',
            'number-field',
            'popover',
            'progress',
            'radio',
            'radio-group',
            'select',
            'switch',
            'toast',
            'tooltip'
        ].map(part => `@base-ui/react/${part}`)
    }
});
