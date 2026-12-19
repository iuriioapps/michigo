import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { FilePicker } from './file-picker';

describe('FilePicker', () => {
    it('opens the system picker from its button and hands over what is picked', async () => {
        const onPick = vi.fn<(files: File[]) => void>();
        render(
            <FilePicker label="Choose files" onPick={onPick}>
                Choose files
            </FilePicker>
        );
        const input = screen.getByLabelText<HTMLInputElement>('Choose files');
        // The real dialog cannot open in a test; the button only has to ask for it.
        const open = vi.spyOn(input, 'click').mockImplementation(() => undefined);

        await userEvent.click(screen.getByRole('button', { name: 'Choose files' }));

        expect(open).toHaveBeenCalledOnce();

        await userEvent.upload(input, new File(['雪'], 'a.srt'));

        expect(onPick.mock.calls[0]?.[0].map(file => file.name)).toEqual(['a.srt']);
    });
});
