import { render, screen } from '@testing-library/react';
import { act } from 'react';
import { describe, expect, it } from 'vitest';

import { createToastManager, Toaster } from './toast';

describe('Toaster', () => {
    it('updates a progress toast in place', async () => {
        const manager = createToastManager();

        render(<Toaster toastManager={manager} />);

        let id = '';

        act(() => {
            id = manager.add({
                type: 'loading',
                title: 'Recounting 28 Sources',
                data: { progress: 10, progressLabel: 'Recounting' }
            });
        });
        const bar = await screen.findByRole('progressbar', { name: 'Recounting' });

        act(() => {
            manager.update(id, { data: { progress: 60, progressLabel: 'Recounting' } });
        });

        await expect.poll(() => bar.getAttribute('aria-valuenow')).toBe('60');
        expect(screen.getAllByRole('progressbar')).toHaveLength(1);
        expect(screen.getByText('Recounting 28 Sources')).toBeInTheDocument();
    });
});
