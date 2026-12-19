import { page } from 'vitest/browser';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { findAxeViolations } from './test/axe';
import { screens, stubText } from './test/screens';
import { settled } from './test/settled';
import { findUntranslatedText, markCatalogText } from './test/untranslated';

// Each screen renders once for three checks: catalog text, then axe in light and in dark.
describe('screens', () => {
    let restore: () => void;

    beforeAll(() => {
        restore = markCatalogText();
    });
    afterAll(() => {
        restore();
    });
    // A row may hold a progress run on fake timers, or widen the window.
    const size = { width: window.innerWidth, height: window.innerHeight };
    afterEach(async () => {
        document.documentElement.classList.remove('dark');
        vi.useRealTimers();
        if (window.innerWidth !== size.width || window.innerHeight !== size.height) {
            await page.viewport(size.width, size.height);
        }
    });

    it.each(screens)(
        '%s shows only catalog text and passes axe in both themes',
        async (_name, show) => {
            await show();
            const catalog = findUntranslatedText(document.body, stubText);
            const light = await findAxeViolations(document.body);

            document.documentElement.classList.add('dark');
            // Colors fade between themes; axe reads them once the transitions end.
            await settled(document.documentElement);
            const dark = await findAxeViolations(document.body);

            expect({ catalog, light, dark }).toEqual({ catalog: [], light: [], dark: [] });
        }
    );
});
