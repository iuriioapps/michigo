import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { Toaster } from '@/components/ui/toast';

import { renderRoute } from '../../test/render';
import { AddSourceDialog } from './add-source-dialog';

// Files a person picks in the system dialog.
const subtitles = [new File(['1\n00:00:01,000 --> 00:00:02,000\n雪'], 'hoshi_s01e07.srt')];

describe('Add Sources', () => {
    it('previews the files, runs the import and sums it up', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources');

        await user.click(await screen.findByRole('button', { name: 'Import' }));
        await user.upload(await screen.findByLabelText('Choose files'), subtitles);

        const dialog = await screen.findByRole('dialog');

        // The dialog may still be fading in; the text is there either way.
        expect(
            within(dialog).getByText('46 of 48 selected. Goes to Ungrouped.')
        ).toBeInTheDocument();
        expect(within(dialog).getByRole('checkbox', { name: 'hoshi_s01e01' })).not.toBeChecked();

        // A partly ticked group ticks every file first; a second click leaves its 44 files out.
        const season = within(dialog).getByRole('checkbox', { name: 'Select Season 3' });
        await user.click(season);
        await user.click(season);
        await user.click(within(dialog).getByRole('button', { name: 'Import 3 files' }));

        expect(
            await screen.findByRole('heading', { name: '2 imported, 5 skipped, 1 failed' })
        ).toBeInTheDocument();
    });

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

    it('keeps what was imported when the run is canceled, and starts over on reopen', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources');

        await user.click(await screen.findByRole('button', { name: 'Import' }));
        await user.upload(await screen.findByLabelText('Choose files'), subtitles);
        await user.click(await screen.findByRole('button', { name: 'Import 46 files' }));
        // Cancel once a few files are in: those stay, and none failed. The window is wide (2 s of
        // the 60 ms ticks), so a slow runner that skips frames still lands in it.
        await screen.findByRole('heading', { name: /Importing ([3-9]|[1-3]\d) of 46/ });
        await user.click(screen.getByRole('button', { name: 'Cancel' }));

        expect(
            await screen.findByRole('heading', { name: /^[1-9]\d* imported, 5 skipped, 0 failed$/ })
        ).toBeVisible();

        // The header's close button and the footer's Close share a name; press the footer one.
        const closes = screen.getAllByRole('button', { name: 'Close' });
        await user.click(closes[closes.length - 1]!);
        await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Import' }));

        expect(await screen.findByRole('button', { name: 'Choose files' })).toBeInTheDocument();
    });

    it('refuses dropped files over the limits before the preview', async () => {
        const user = userEvent.setup();
        render(
            <Toaster>
                <AddSourceDialog
                    onPaste={async () => undefined}
                    open
                    onClose={() => undefined}
                    project="星降る森の旅人"
                    group="Season 1"
                    files={[new File([], 'broken.srt')]}
                />
            </Toaster>
        );

        expect(await screen.findByText(/Michigo could not read any text from/)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Choose another file' }));

        expect(screen.queryByText(/could not read any text/)).not.toBeInTheDocument();
    });

    it('keeps the drop highlight while files move over the parts of the zone', async () => {
        render(
            <Toaster>
                <AddSourceDialog
                    onPaste={async () => undefined}
                    open
                    onClose={() => undefined}
                    project="星降る森の旅人"
                    group="Season 1"
                />
            </Toaster>
        );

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

    it('goes straight to the preview for dropped files within the limits', async () => {
        render(
            <Toaster>
                <AddSourceDialog
                    onPaste={async () => undefined}
                    open
                    onClose={() => undefined}
                    project="星降る森の旅人"
                    group="Season 1"
                    files={[new File(['テキスト'], 'hoshi_s01e07.srt')]}
                />
            </Toaster>
        );

        expect(await screen.findByRole('button', { name: 'Import 3 files' })).toBeInTheDocument();
    });
});
