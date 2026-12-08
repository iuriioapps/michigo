import { render } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { screens, stubText } from '../test/screens';
import { findUntranslatedText, markCatalogText } from '../test/untranslated';

describe('catalog text', () => {
    let restore: () => void;

    beforeAll(() => {
        restore = markCatalogText();
    });
    afterAll(() => {
        restore();
    });

    it('finds text that does not come from the catalog', () => {
        render(
            <div>
                <p>⟦From the catalog⟧</p>
                <p>Hardcoded</p>
                <button type="button" aria-label="Close" title="⟦Close⟧" />
                <p>Starfall · 1,234</p>
            </div>
        );

        expect(findUntranslatedText(document.body, [])).toEqual([
            'Hardcoded',
            'Starfall · 1,234',
            'aria-label="Close"'
        ]);
    });

    it.each(screens)('is the only text on %s', async (_name, show) => {
        await show();

        expect(findUntranslatedText(document.body, stubText)).toEqual([]);
    });
});
