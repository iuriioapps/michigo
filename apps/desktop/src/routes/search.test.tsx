import { screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../test/render';

describe('Search', () => {
    it('searches the Project it starts from and marks the match', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources');

        await user.type(await screen.findByRole('searchbox', { name: 'Search' }), '魔法{Enter}');

        const title = await screen.findByRole('heading', { name: 'Search: 魔法', level: 1 });

        expect(title).toBeVisible();
        // Only the query is Japanese.
        expect(title).not.toHaveAttribute('lang');
        expect(within(title).getByText('魔法')).toHaveAttribute('lang', 'ja');
        expect(screen.getByRole('radio', { name: 'This Project' })).toBeChecked();
        expect(screen.queryByRole('radio', { name: 'This Source' })).not.toBeInTheDocument();

        const sentences = screen.getByRole('region', { name: 'Sentences' });

        expect(within(sentences).getAllByText('魔法', { selector: 'mark' }).length).toBeGreaterThan(
            0
        );

        await user.click(screen.getByRole('button', { name: '魔法使い' }));

        expect(await screen.findByRole('dialog', { name: 'Word detail' })).toBeVisible();
    });

    it('says when nothing matches and offers to add the text as a word', async () => {
        const user = userEvent.setup();
        renderRoute('/search?q=ぬるぽ');

        expect(await screen.findByRole('heading', { name: 'Nothing matches' })).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Search everything' })).not.toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Add it as a word' }));

        expect(await screen.findByRole('dialog', { name: 'Add word' })).toBeInTheDocument();
    });

    it('keeps the starting Project for a new search and starts the page over', async () => {
        const user = userEvent.setup();
        renderRoute('/projects/hoshi/sources');

        const field = await screen.findByRole('searchbox', { name: 'Search' });
        await user.type(field, '魔法{Enter}');
        // The radio itself is hidden behind its pill, which a person clicks.
        await user.click(await screen.findByText('Everything'));
        expect(screen.getByRole('radio', { name: 'Everything' })).toBeChecked();
        await user.clear(field);
        await user.type(field, '雪{Enter}');

        expect(await screen.findByRole('heading', { name: 'Search: 雪', level: 1 })).toBeVisible();
        expect(screen.getByRole('radio', { name: 'This Project' })).toBeChecked();
    });
});
