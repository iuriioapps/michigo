import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { findAxeViolations } from './test/axe';
import { screens, settled, stubText } from './test/screens';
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
    afterEach(() => {
        document.documentElement.classList.remove('dark');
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
