import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { findAxeViolations } from './axe';

describe('findAxeViolations', () => {
    it('reports a button without a name', async () => {
        // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- the violation under test
        const { container } = render(<button type="button" />);

        expect(await findAxeViolations(container)).toEqual(['button-name: button']);
    });

    it('passes a named button', async () => {
        const { container } = render(<button type="button">Save</button>);

        expect(await findAxeViolations(container)).toEqual([]);
    });

    it('reports text with too little contrast', async () => {
        const { container } = render(
            <p className="bg-base text-[var(--color-border-base)]">Faint</p>
        );

        expect(await findAxeViolations(container)).toEqual(['color-contrast: p']);
    });
});
