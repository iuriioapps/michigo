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

    it('appears on a focusable wrapper around a disabled control', async () => {
        render(
            <Tooltip.Root>
                {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the disabled button cannot take focus, so its wrapper does */}
                <Tooltip.Trigger render={<span tabIndex={0} aria-describedby="reason" />}>
                    <Button disabled>Add to Card Queue</Button>
                </Tooltip.Trigger>
                <Tooltip.Popup id="reason">
                    Turn on Anki in Settings to use the Card Queue.
                </Tooltip.Popup>
            </Tooltip.Root>
        );

        await userEvent.keyboard('{Tab}');

        expect(await screen.findByText(/Turn on Anki/)).toBeInTheDocument();
        expect(document.activeElement).toHaveAccessibleDescription(
            'Turn on Anki in Settings to use the Card Queue.'
        );
    });
});
