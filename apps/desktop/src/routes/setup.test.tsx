import { screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../test/render';

describe('First start', () => {
    it('opens Michigo only once the Tokenizer dictionary is installed', async () => {
        const user = userEvent.setup();
        const { router } = renderRoute('/setup');

        const open = await screen.findByRole('button', { name: 'Open Michigo' });

        // The first start comes before the app: no sidebar.
        expect(screen.queryByRole('link', { name: /Word Bank/ })).not.toBeInTheDocument();

        expect(open).toHaveAttribute('aria-disabled', 'true');
        expect(open).toHaveAccessibleDescription(
            'Open Michigo turns on when the Tokenizer dictionary is installed. Reference data can finish later.'
        );
        await expect.poll(() => open.getAttribute('aria-disabled'), { timeout: 8000 }).toBeNull();
        expect(screen.getByRole('status')).toHaveTextContent(
            'The Tokenizer dictionary is installed. Michigo can open.'
        );

        await user.click(open);

        await expect.poll(() => router.state.location.pathname).toBe('/');
    });
});
