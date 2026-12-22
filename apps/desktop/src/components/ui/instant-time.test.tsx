import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import '@/i18n';

import { InstantTime } from './instant-time';

describe('InstantTime', () => {
    it('shows the date or the date and time, with the exact instant in dateTime', () => {
        render(
            <>
                <InstantTime value={1_790_294_400_000} format="date" />
                <InstantTime value={1_790_294_400_120} format="dateTime" />
            </>
        );

        expect(screen.getByText('Sep 25, 2026')).toHaveAttribute(
            'datetime',
            '2026-09-25T00:00:00Z'
        );
        expect(screen.getByText('Sep 25, 2026, 12:00 AM')).toHaveAttribute(
            'datetime',
            '2026-09-25T00:00:00.12Z'
        );
    });
});
