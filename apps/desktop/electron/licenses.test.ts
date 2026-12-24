import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const app = path.join(import.meta.dirname, '..');
const read = (...parts: string[]) => readFile(path.join(app, ...parts), 'utf8');

describe('the font licenses', () => {
    it('hold the copyright notice of every bundled font', async () => {
        const css = await read('src', 'index.css');
        const licenses = await read('licenses', 'fonts.txt');
        const packages = await Promise.all(
            [...css.matchAll(/@import '(@fontsource[^/]*\/[^/']+)/g)].map(async ([, name = '']) => {
                const metadata: unknown = JSON.parse(
                    await read('node_modules', name, 'metadata.json')
                );
                return String(Object(metadata).family);
            })
        );
        const files = [...css.matchAll(/@font-face \{\s*font-family: '([^']+)'/g)].map(
            ([, family = '']) => family
        );
        const missing = [...packages, ...files].filter(
            family => !new RegExp(`\n${family}\n(Copyright|\\(c\\)) `).test(licenses)
        );

        expect(files).toEqual(['Lora']);
        expect(packages.length).toBeGreaterThan(0);
        expect(missing).toEqual([]);
    });

    it('cover the unmodified Lora, whose license reserves the name for it', async () => {
        const lora = await readFile(path.join(app, 'src', 'assets', 'fonts', 'lora.woff2'));

        expect(createHash('sha256').update(lora).digest('hex')).toBe(
            'e4359fb64060d178a1a2d14e56e6dcba97a79361328e0492b67891e7a454e1e3'
        );
    });

    it('hold the whole license and ship with the app', async () => {
        const licenses = await read('licenses', 'fonts.txt');

        expect(licenses).toContain('SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007');
        expect(licenses).toContain('PERMISSION & CONDITIONS');
        expect(licenses.trimEnd()).toMatch(/OTHER DEALINGS IN THE FONT SOFTWARE\.$/);
        expect(await read('electron-builder.yml')).toMatch(/extraResources:\n {2}- licenses\/\*\*/);
    });
});
