import { render } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { findUntranslatedText, markCatalogText } from '../test/untranslated';

// The screens themselves run this check in `src/screens.test.tsx`.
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

    it('takes a link inside a catalog sentence as catalog text, and no other link', () => {
        render(
            <div>
                <p>
                    ⟦File a <a href="#report">bug report</a>.⟧
                </p>
                <p>
                    See <a href="#other">the docs</a>
                </p>
            </div>
        );

        expect(findUntranslatedText(document.body, [])).toEqual(['See', 'the docs']);
    });
});
