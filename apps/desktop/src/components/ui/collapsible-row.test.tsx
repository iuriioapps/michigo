import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { CollapsibleRow } from './collapsible-row';

describe('CollapsibleRow', () => {
    it('shows and hides its content from the chevron', async () => {
        render(
            <CollapsibleRow label="Season 1" summary="Season 1">
                Episode 1
            </CollapsibleRow>
        );
        const trigger = screen.getByRole('button', { name: 'Season 1' });

        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByText('Episode 1')).not.toBeInTheDocument();

        await userEvent.click(trigger);

        expect(trigger).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('Episode 1')).toBeVisible();

        await userEvent.keyboard('{Enter}');

        expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });
});
