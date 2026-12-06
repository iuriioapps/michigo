import { describe, expect, it } from 'vitest';

import { findAxeViolations } from './test/axe';
import { screens } from './test/screens';

describe('accessibility', () => {
    it.each(screens)('finds no serious axe violation on %s', async (_name, show) => {
        await show();

        expect(await findAxeViolations(document.body)).toEqual([]);
    });
});
