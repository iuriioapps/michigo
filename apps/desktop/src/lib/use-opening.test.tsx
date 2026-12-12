import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useDialogRound } from './use-opening';

describe('useDialogRound', () => {
    it('starts a new round after the closing fade, or on a reopen that skipped it', () => {
        const { result, rerender } = renderHook(({ open }) => useDialogRound(open), {
            initialProps: { open: false }
        });

        rerender({ open: true });
        expect(result.current[0]).toBe(0);

        // Closed and faded out: the next opening uses the new round as it is.
        rerender({ open: false });
        act(() => {
            result.current[1]();
        });
        rerender({ open: true });
        expect(result.current[0]).toBe(1);

        // Reopened before the fade ended: the opening itself starts a new round.
        rerender({ open: false });
        rerender({ open: true });
        expect(result.current[0]).toBe(2);
    });
});
