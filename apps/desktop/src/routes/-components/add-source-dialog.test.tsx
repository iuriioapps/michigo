import { act, fireEvent, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../../test/render';

describe('Add Sources', () => {
    it('names a pasted text after its first line until a title is typed', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources');

        await user.click(await screen.findByRole('button', { name: 'Import' }));
        await user.click(await screen.findByRole('button', { name: 'Paste text' }));
        const text = await screen.findByRole('textbox', { name: 'Text' });

        // The Paste text button is gone, so focus moves to the field that replaced it.
        await expect.poll(() => document.activeElement).toBe(text);
        await user.keyboard('雪の村{Enter}二行目');

        const title = screen.getByRole('textbox', { name: 'Title (required)' });

        expect(title).toHaveValue('雪の村');

        // An emptied title stays empty, and the Source cannot be added without one.
        await user.clear(title);
        expect(screen.getByRole('button', { name: 'Add Source' })).toBeDisabled();
        await user.type(title, '雪');

        await user.click(screen.getByRole('button', { name: 'Add Source' }));

        await expect.poll(() => screen.queryByRole('textbox', { name: 'Text' })).toBeNull();
    });

    it('keeps the drop highlight while files move over the parts of the zone', async () => {
        renderRoute('/projects/hoshi/sources');
        await userEvent.click(await screen.findByRole('button', { name: 'Import' }));

        const heading = await screen.findByText('Drop files, folders or zip archives here');
        const zone = heading.parentElement!;

        act(() => {
            fireEvent.dragOver(zone);
        });
        expect(zone).toHaveAttribute('data-over');

        // Onto the heading inside the zone: still over it.
        act(() => {
            fireEvent.dragLeave(zone, { relatedTarget: heading });
        });
        expect(zone).toHaveAttribute('data-over');

        // Out of the zone: the highlight ends.
        act(() => {
            fireEvent.dragLeave(zone, { relatedTarget: document.body });
        });
        expect(zone).not.toHaveAttribute('data-over');
    });
});
