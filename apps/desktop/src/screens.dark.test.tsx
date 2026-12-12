import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { findAxeViolations } from './test/axe';
import { screens } from './test/screens';

// The same screens in the dark theme, so a token that only fails on dark fails here.
describe('accessibility in the dark theme', () => {
    beforeEach(() => {
        document.documentElement.classList.add('dark');
    });

    afterEach(() => {
        document.documentElement.classList.remove('dark');
    });

    it.each(screens)('finds no serious axe violation on %s', async (_name, show) => {
        await show();

        expect(await findAxeViolations(document.body)).toEqual([]);
    });
});
