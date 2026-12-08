import { render, screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';

import { GrammarList, type GrammarListPattern } from './grammar-list';

const patterns: GrammarListPattern[] = [
    {
        id: 'a',
        pattern: '〜てしまう',
        meaning: 'to do completely',
        count: 3,
        known: false,
        examples: [{ id: 'e', before: '遅れ', match: 'てしまって', after: '', source: '第2話' }]
    },
    { id: 'b', pattern: '〜ながら', meaning: 'while doing', count: 1, known: true, examples: [] }
];

describe('GrammarList', () => {
    it('lists unknown patterns with their sentences, then Known ones, and reports a change', async () => {
        const onKnownChange = vi.fn<(id: string, known: boolean) => void>();
        const onShowAll = vi.fn<(id: string) => void>();
        render(
            <GrammarList patterns={patterns} onKnownChange={onKnownChange} onShowAll={onShowAll} />
        );

        const unknown = screen.getByRole('region', { name: 'Unknown patterns' });
        const known = screen.getByRole('region', { name: 'Known patterns' });

        expect(within(unknown).getByText('てしまって')).toBeInTheDocument();
        expect(within(known).queryByText('てしまって')).not.toBeInTheDocument();

        await userEvent.click(within(unknown).getByRole('button', { name: 'Mark Known' }));
        await userEvent.click(within(known).getByRole('button', { name: 'Mark unknown' }));
        await userEvent.click(
            within(unknown).getByRole('button', { name: 'Show all 3 sentences' })
        );

        expect(onKnownChange.mock.calls).toEqual([
            ['a', true],
            ['b', false]
        ]);
        expect(onShowAll).toHaveBeenCalledWith('a');
    });

    it('leaves out Show all and the Source names on a Source tab', () => {
        render(
            <GrammarList
                patterns={patterns}
                showSource={false}
                onKnownChange={vi.fn<() => void>()}
            />
        );

        expect(screen.queryByText('第2話')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument();
    });

    it('says so when every pattern is Known', () => {
        render(
            <GrammarList
                patterns={patterns.map(item => ({ ...item, known: true }))}
                onKnownChange={vi.fn<() => void>()}
                onShowAll={vi.fn<() => void>()}
            />
        );

        expect(
            screen.getByText('Every Grammar Pattern in this Scope is Known.')
        ).toBeInTheDocument();
    });
});
