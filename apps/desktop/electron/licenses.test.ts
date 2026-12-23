import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const app = path.join(import.meta.dirname, '..');

describe('the font licenses', () => {
    it('ship with the app and name every bundled font', async () => {
        const licenses = await readFile(path.join(app, 'licenses', 'fonts.txt'), 'utf8');
        const css = await readFile(path.join(app, 'src', 'index.css'), 'utf8');
        const packages = [...css.matchAll(/@import '(@fontsource[^/]*\/[^/']+)/g)].map(
            ([, name = '']) => name
        );

        expect(packages.length).toBeGreaterThan(0);
        for (const name of packages) {
            const metadata: unknown = JSON.parse(
                await readFile(path.join(app, 'node_modules', name, 'metadata.json'), 'utf8')
            );
            const { family } = Object(metadata);
            expect(licenses).toContain(`\n${String(family)}\n`);
        }
        expect(await readFile(path.join(app, 'electron-builder.yml'), 'utf8')).toMatch(
            /extraResources:\n {2}- licenses\/\*\*/
        );
    });
});
