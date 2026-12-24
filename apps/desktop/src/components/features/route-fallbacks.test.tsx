import { EventPublisher } from '@orpc/client';
import { act, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { createApiStub, renderRoute } from '@/test/render';

describe('route fallbacks', () => {
    it('shows the not-found page inside the app shell for an unknown path', async () => {
        renderRoute('/no-such-page');

        expect(
            await screen.findByRole('heading', { name: 'Page not found', level: 1 })
        ).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Back to projects' })).toHaveAttribute('href', '/');
    });

    it('shows only the code of a main-process error in the content pane, and Try again clears it', async () => {
        const user = userEvent.setup();
        const errors = new EventPublisher<{ error: string }>();
        const showLogs = vi.fn<() => Promise<void>>(() => Promise.resolve());
        const copyDiagnostics = vi.fn<() => Promise<void>>(() => Promise.resolve());
        const stub = createApiStub();
        renderRoute(
            '/',
            createApiStub({
                app: {
                    ...stub.app,
                    errors: () => Promise.resolve(errors.subscribe('error')),
                    copyDiagnostics
                },
                folders: { ...stub.folders, showLogs }
            })
        );
        expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument();
        // The page subscribes through the async client, so wait until it listens.
        await vi.waitFor(() => {
            expect(errors.size).toBe(1);
        });

        act(() => {
            errors.publish('error', 'main.uncaught');
        });

        expect(
            await screen.findByRole('heading', { name: 'Something went wrong', level: 1 })
        ).toBeInTheDocument();
        expect(screen.getByText('Error code: main.uncaught')).toBeInTheDocument();
        expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();

        // Diagnostics and the log folder, for a bug report.
        await user.click(screen.getByRole('button', { name: 'Copy diagnostics' }));
        expect(
            await screen.findByText('Diagnostics copied. Paste them into your bug report.')
        ).toBeInTheDocument();
        expect(copyDiagnostics).toHaveBeenCalledOnce();
        await user.click(screen.getByRole('button', { name: 'Open log folder' }));
        await vi.waitFor(() => {
            expect(showLogs).toHaveBeenCalledOnce();
        });
        expect(screen.getByRole('link', { name: 'bug report on GitHub' })).toHaveAttribute(
            'href',
            'https://github.com/iuriioapps/michigo/issues/new'
        );

        await user.click(screen.getByRole('button', { name: 'Try again' }));

        expect(
            await screen.findByRole('heading', { name: 'Projects', level: 1 })
        ).toBeInTheDocument();
        expect(screen.queryByText('Error code: main.uncaught')).not.toBeInTheDocument();
    });
});
