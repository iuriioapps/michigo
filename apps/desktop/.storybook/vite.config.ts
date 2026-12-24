import { URL, fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [react(), tailwindcss()],
    resolve: {
        alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) }
    },
    // As in the app's own config, so light-dark() reaches the page.
    build: { target: 'chrome156' },
    // Pre-bundled up front: found one at a time, each entry made Vite re-bundle in the middle of
    // a test run, which failed the files that were loading.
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
        ]
            .map(part => `@base-ui/react/${part}`)
            .concat(
                '@orpc/client',
                '@orpc/client/message-port',
                '@orpc/tanstack-query',
                '@tanstack/react-query',
                '@tanstack/react-router',
                '@tanstack/react-table',
                '@tanstack/react-virtual',
                '@atlaskit/pragmatic-drag-and-drop/combine',
                '@atlaskit/pragmatic-drag-and-drop/element/adapter',
                '@atlaskit/pragmatic-drag-and-drop/element/pointer-outside-of-preview',
                '@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview',
                '@atlaskit/pragmatic-drag-and-drop/external/adapter',
                '@atlaskit/pragmatic-drag-and-drop/external/file',
                '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element',
                '@atlaskit/pragmatic-drag-and-drop-auto-scroll/external',
                '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/attach-closest-edge',
                '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/extract-closest-edge',
                '@atlaskit/pragmatic-drag-and-drop-hitbox/util/get-reorder-destination-index',
                'zod'
            )
    }
});
