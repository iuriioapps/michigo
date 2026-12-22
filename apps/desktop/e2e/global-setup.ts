import { createRequire } from 'node:module';

/**
 * Electron 45 has no install script: it downloads its binary the first time it is required.
 * Each e2e file runs in its own worker, so on a fresh install two downloads raced, and a launch
 * found the binary half written (`spawn ETXTBSY`). Requiring it here downloads it once first.
 */
export function setup() {
    createRequire(import.meta.url)('electron');
}
