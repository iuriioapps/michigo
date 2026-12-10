import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import '../../i18n';
import { CardPreview } from './card-preview';

describe('CardPreview', () => {
    it('marks only Japanese values with lang and escapes markup and quotes', () => {
        render(
            <CardPreview
                card={{
                    id: 'test',
                    spelling: '冒険',
                    reading: 'ぼうけん',
                    meaning: 'an "adventure" <b>bold</b>',
                    status: 'ready'
                }}
                format="expression"
            />
        );

        const document = screen.getByTitle('Card preview of 冒険').getAttribute('srcdoc') ?? '';

        expect(document).toContain('<div class="value" lang="ja">冒険</div>');
        // An English value carries no lang, never the word "undefined".
        expect(document).toContain(
            '<div class="value">an &quot;adventure&quot; &lt;b&gt;bold&lt;/b&gt;</div>'
        );
        expect(document).not.toContain('undefined');
    });
});
