import { act, screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setSetupProblems, setTokenizerInstalled } from '../fake/setup';
import { renderRoute } from '../test/render';

describe('First start', () => {
    afterEach(() => {
        vi.useRealTimers();
        setTokenizerInstalled(true);
        setSetupProblems('none');
    });

    it('stops a failed download until Retry, and asks before another Manifest', async () => {
        const user = userEvent.setup();
        setSetupProblems({ download: 'interrupted' });
        renderRoute('/setup');

        expect(
            await screen.findByText(/161 MB of 384 MB are kept\. Retry continues from there\./)
        ).toBeVisible();
        expect(screen.getByRole('progressbar', { name: 'Tokenizer dictionary' })).toHaveAttribute(
            'aria-valuenow',
            '161'
        );

        await user.click(screen.getByRole('button', { name: 'Retry' }));
        expect(screen.queryByText(/connection timed out/)).not.toBeInTheDocument();
        await expect
            .poll(() =>
                Number(
                    screen
                        .getByRole('progressbar', { name: 'Tokenizer dictionary' })
                        .getAttribute('aria-valuenow')
                )
            )
            .toBeGreaterThan(161);

        await user.click(screen.getByRole('button', { name: 'Use another Manifest' }));
        const warning = await screen.findByRole('alertdialog', {
            name: 'Use a Manifest from manifests.example.org?'
        });
        await user.click(within(warning).getByRole('button', { name: 'Use this Manifest' }));
        // The toast is still fading in, so the check is that it is there.
        expect(await screen.findByText('Michigo will read the other Manifest')).toBeInTheDocument();
    });

    it('opens a new install on the first start, whatever page it asks for', async () => {
        setTokenizerInstalled(false);
        const { router } = renderRoute('/words');

        expect(await screen.findByRole('heading', { name: 'Set up Michigo' })).toBeVisible();
        expect(router.state.location.pathname).toBe('/setup');
    });

    it('opens Michigo only once the Tokenizer dictionary is installed', async () => {
        const user = userEvent.setup();
        // The download steps on an interval; a fake one runs it to the end at once.
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
        const { router } = renderRoute('/setup');

        const open = await screen.findByRole('button', { name: 'Open Michigo' });

        // The first start comes before the app: no sidebar.
        expect(screen.queryByRole('link', { name: /Word Bank/ })).not.toBeInTheDocument();

        expect(open).toHaveAttribute('aria-disabled', 'true');
        expect(open).toHaveAccessibleDescription(
            'Open Michigo turns on when the Tokenizer dictionary is installed. Reference data can finish later.'
        );
        act(() => {
            vi.advanceTimersByTime(60_000);
        });
        await expect.poll(() => open.getAttribute('aria-disabled')).toBeNull();
        expect(screen.getByRole('status')).toHaveTextContent(
            'The Tokenizer dictionary is installed. Michigo can open.'
        );

        await user.click(open);

        await expect.poll(() => router.state.location.pathname).toBe('/');
    });
});
