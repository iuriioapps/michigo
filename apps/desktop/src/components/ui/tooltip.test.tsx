import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { Button } from './button';
import * as Tooltip from './tooltip';

describe('Tooltip', () => {
    it('appears when its trigger gets keyboard focus', async () => {
        render(
            <Tooltip.Root>
                <Tooltip.Trigger render={<Button aria-label="Reading options" />}>
                    Aa
                </Tooltip.Trigger>
                <Tooltip.Popup>Show reading options</Tooltip.Popup>
            </Tooltip.Root>
        );

        await userEvent.keyboard('{Tab}');

        expect(screen.getByRole('button', { name: 'Reading options' })).toHaveFocus();
        expect(await screen.findByText('Show reading options')).toBeInTheDocument();
    });

    it('describes a disabled control that keeps its focus', async () => {
        render(
            <Tooltip.Root>
                <Tooltip.Trigger render={<Button aria-disabled aria-describedby="reason" />}>
                    Add to Card Queue
                </Tooltip.Trigger>
                <span id="reason" className="sr-only">
                    Turn on Anki in Settings to use the Card Queue.
                </span>
                <Tooltip.Popup>Turn on Anki in Settings to use the Card Queue.</Tooltip.Popup>
            </Tooltip.Root>
        );
        const button = screen.getByRole('button', { name: 'Add to Card Queue' });

        expect(button).toHaveAttribute('aria-disabled', 'true');
        expect(button).toHaveAccessibleDescription(
            'Turn on Anki in Settings to use the Card Queue.'
        );

        await userEvent.keyboard('{Tab}');

        expect(button).toHaveFocus();
        // The sr-only reason is always there; the popup adds the visible copy.
        await expect.poll(() => screen.getAllByText(/Turn on Anki/)).toHaveLength(2);
    });

    it('appears when the pointer rests on its trigger', async () => {
        render(
            <Tooltip.Root>
                <Tooltip.Trigger delay={0} render={<Button aria-label="Reading options" />}>
                    Aa
                </Tooltip.Trigger>
                <Tooltip.Popup>Show reading options</Tooltip.Popup>
            </Tooltip.Root>
        );

        await userEvent.hover(screen.getByRole('button', { name: 'Reading options' }));

        expect(await screen.findByText('Show reading options')).toBeInTheDocument();
    });
});
