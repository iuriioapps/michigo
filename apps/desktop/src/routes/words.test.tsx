import { screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../test/render';

// A file a person picks in the system dialog.
const csv = new File(['expression,kana\n食べる,たべる'], 'known-words.csv');

describe('Word Bank', () => {
    it('walks a CSV import from the file to the result', async () => {
        const user = userEvent.setup();
        renderRoute('/words');

        await user.click(await screen.findByRole('button', { name: 'Import CSV' }));
        await user.upload(await screen.findByLabelText('Choose a file'), csv);

        const dialog = await screen.findByRole('dialog', {
            name: 'Import words from known-words.csv'
        });

        await user.click(within(dialog).getByRole('button', { name: 'Preview' }));
        await user.click(await screen.findByRole('checkbox', { name: 'ググる' }));
        await user.click(screen.getByRole('button', { name: 'Import 381 words' }));

        expect(await screen.findByRole('dialog', { name: 'Import finished' })).toBeInTheDocument();
    });

    it('starts a CSV import over when it opens again', async () => {
        const user = userEvent.setup();
        renderRoute('/words');

        await user.click(await screen.findByRole('button', { name: 'Import CSV' }));
        await user.upload(await screen.findByLabelText('Choose a file'), csv);
        await user.click(await screen.findByRole('button', { name: 'Cancel' }));
        await expect.poll(() => screen.queryByRole('dialog')).toBeNull();

        await user.click(screen.getByRole('button', { name: 'Import CSV' }));

        // It fades in, so the check waits for the end of the fade.
        await expect
            .poll(() => screen.queryByRole('button', { name: 'Choose a file' }))
            .toBeVisible();
    });

    it('marks the ticked words Known from Update from Anki', async () => {
        const user = userEvent.setup();
        renderRoute('/words');

        await user.click(await screen.findByRole('button', { name: 'Update from Anki' }));
        await user.click(await screen.findByRole('button', { name: 'Continue' }));
        await user.click(await screen.findByRole('checkbox', { name: 'Include 魔法' }));
        await user.click(screen.getByRole('button', { name: 'Mark 4 words Known' }));

        expect(await screen.findByText('4 words marked Known')).toBeInTheDocument();
    });

    it('keeps focus on a CSV option while it is ticked', async () => {
        const user = userEvent.setup();
        renderRoute('/words');

        await user.click(await screen.findByRole('button', { name: 'Import CSV' }));
        await user.upload(await screen.findByLabelText('Choose a file'), csv);

        const overwrite = await screen.findByRole('checkbox', {
            name: 'Overwrite my existing translations and notes'
        });
        await user.click(overwrite);

        expect(overwrite).toHaveFocus();
    });
});
