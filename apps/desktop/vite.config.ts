import { URL, fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { type Plugin, defineConfig } from 'vite';
import electron from 'vite-plugin-electron/simple';

// The dev server needs an inline React Refresh preamble and a websocket for
// HMR. Neither exists in the built app, so only `vite dev` loosens the CSP.
const devCsp: Plugin = {
    name: 'michigo:dev-csp',
    apply: 'serve',
    transformIndexHtml: html =>
        html
            .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
            .replace("connect-src 'self'", "connect-src 'self' ws:")
};

// @fontsource names a .woff beside every .woff2. Chromium never reads it, and with the Japanese
// fonts the copies would add about 8 MB to the app.
const woff2Only: Plugin = {
    name: 'michigo:woff2-only',
    apply: 'build',
    generateBundle(_options, bundle) {
        for (const [name, file] of Object.entries(bundle)) {
            if (name.endsWith('.woff')) {
                delete bundle[name];
            } else if (file.type === 'asset' && name.endsWith('.css')) {
                file.source = String(file.source).replaceAll(
                    /,\s*url\([^)]+\.woff\)\s*format\(["']?woff["']?\)/g,
                    ''
                );
            }
        }
    }
};

export default defineConfig({
    // Production loads from file://, so asset paths must be relative.
    base: './',
    plugins: [
        // Must precede react(): it rewrites the route files before the JSX
        // transform sees them.
        tanstackRouter({
            target: 'react',
            // Off deliberately. Code splitting emits dynamic import()s, and Chromium
            // treats file:// as an opaque origin, so they fail in the packaged app.
            // A desktop bundle has no network latency to hide anyway.
            autoCodeSplitting: false,
            // Without this a co-located `settings.test.tsx` would be generated into
            // the tree as the route `/settings/test`.
            routeFileIgnorePattern: '\\.test\\.tsx?$'
        }),
        react(),
        tailwindcss(),
        devCsp,
        woff2Only,
        electron({
            main: {
                // Each worker is an entry of its own, which main starts by its path.
                entry: {
                    'main': 'electron/main.ts',
                    'batch-worker': 'electron/batch-worker.ts',
                    'storage-worker': 'electron/storage-worker.ts',
                    'tokenizer-process': 'electron/tokenizer-process.ts'
                },
                // Vite cannot bundle a native module. electron-builder copies it from `dependencies`.
                vite: { build: { rolldownOptions: { external: ['lindera'] } } }
            },
            preload: {
                input: 'electron/preload.ts',
                vite: {
                    build: {
                        // Sandboxed preload scripts must be CommonJS.
                        rolldownOptions: {
                            output: { format: 'cjs', entryFileNames: 'preload.cjs' }
                        }
                    }
                }
            }
        })
    ],
    resolve: {
        alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }
    },
    build: {
        // Electron's own Chromium. For an older one the build rewrites light-dark(), and a `.light` or
        // `.dark` scope inside the other theme then keeps the outer colors.
        target: 'chrome156',
        // No asset becomes a data: URL: the CSP takes fonts from 'self' only, and a file:// app
        // gains nothing from inlining. A small font subset was refused this way.
        assetsInlineLimit: 0
    }
});
