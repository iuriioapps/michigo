import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { type ReaderBlock, ReaderText, type ReaderTextProps, type TokenRange } from './reader-text';

const word = (text: string) => ({ text, wordId: text });

// 0 旅, 1 の, 2 村, 3 。 | 4 雪, 5 が, 6 降る, 7 。
const blocks: ReaderBlock[] = [
    {
        id: 'l1',
        sentences: [
            { id: 's1', tokens: [word('旅'), word('の'), word('村'), { text: '。', wordId: null }] }
        ]
    },
    {
        id: 'l2',
        sentences: [
            {
                id: 's2',
                tokens: [word('雪'), word('が'), word('降る'), { text: '。', wordId: null }]
            }
        ]
    }
];

// The feature's side: it owns the focus and the range, as the pattern is controlled.
function Reader(props: Partial<ReaderTextProps>) {
    const [focusedToken, setFocusedToken] = useState<number | null>(null);
    const [selection, setSelection] = useState<TokenRange | null>(null);

    return (
        <ReaderText
            layout="lines"
            blocks={blocks}
            focusedToken={focusedToken}
            selection={selection}
            onFocusToken={setFocusedToken}
            {...props}
            onSelectRange={range => {
                setSelection(range);
                props.onSelectRange?.(range);
            }}
        />
    );
}

describe('ReaderText', () => {
    it('is one Tab stop that the arrow keys move through the words', async () => {
        const onOpenWord = vi.fn<(...args: unknown[]) => void>();
        const onPlay = vi.fn<(...args: unknown[]) => void>();

        render(<Reader onOpenWord={onOpenWord} onPlay={onPlay} />);

        await userEvent.keyboard('{Tab}');
        expect(screen.getByRole('button', { name: '旅' })).toHaveFocus();

        await userEvent.keyboard('{ArrowRight}{ArrowRight}');
        expect(screen.getByRole('button', { name: '村' })).toHaveFocus();

        await userEvent.keyboard('{ArrowRight}');
        expect(screen.getByRole('button', { name: '雪' })).toHaveFocus();

        await userEvent.keyboard('{ArrowUp}');
        expect(screen.getByRole('button', { name: '旅' })).toHaveFocus();

        await userEvent.keyboard('{ArrowDown}{Enter}');
        expect(onOpenWord).toHaveBeenCalledWith('雪', 4);

        await userEvent.keyboard('{Shift>}P{/Shift}');
        expect(onPlay).toHaveBeenCalledWith('l2');

        await userEvent.keyboard('{Tab}');
        expect(screen.getByRole('button', { name: '雪' })).not.toHaveFocus();
    });

    it('extends a range with Shift and the arrows and clears it with Escape', async () => {
        const onSelectRange = vi.fn<(...args: unknown[]) => void>();

        render(<Reader onSelectRange={onSelectRange} />);

        await userEvent.click(screen.getByRole('button', { name: '雪' }));
        await userEvent.keyboard('{Shift>}{ArrowRight}{ArrowRight}{/Shift}');

        expect(onSelectRange).toHaveBeenLastCalledWith({ anchor: 4, focus: 6 });
        expect(screen.getByRole('button', { name: '降る' })).toHaveFocus();
        expect(getSelection()?.toString()).toBe('雪が降る');

        await userEvent.keyboard('{Escape}');

        expect(onSelectRange).toHaveBeenLastCalledWith(null);
        expect(getSelection()?.isCollapsed).toBe(true);
    });

    it('selects from the focused word to a shift-clicked one', async () => {
        const onSelectRange = vi.fn<(...args: unknown[]) => void>();

        render(<Reader onSelectRange={onSelectRange} />);

        await userEvent.click(screen.getByRole('button', { name: '旅' }));
        await userEvent.keyboard('{Shift>}');
        await userEvent.click(screen.getByRole('button', { name: '村' }));
        await userEvent.keyboard('{/Shift}');

        expect(onSelectRange).toHaveBeenLastCalledWith({ anchor: 0, focus: 2 });
    });

    it('opens the Grammar Pattern of a word inside one', async () => {
        const onOpenPattern = vi.fn<(...args: unknown[]) => void>();
        const onOpenWord = vi.fn<(...args: unknown[]) => void>();
        const pattern: ReaderBlock = {
            id: 'l1',
            sentences: [
                { id: 's1', tokens: [{ text: 'てしまう', wordId: 'w', patternIds: ['te-shimau'] }] }
            ]
        };

        render(<Reader blocks={[pattern]} onOpenPattern={onOpenPattern} onOpenWord={onOpenWord} />);
        await userEvent.click(screen.getByRole('button', { name: 'てしまう' }));

        expect(onOpenPattern).toHaveBeenCalledWith('te-shimau', 0);
        expect(onOpenWord).not.toHaveBeenCalled();
    });

    it('measures the first frame of an episode of 400 Lines', async () => {
        const tokens = Array.from({ length: 20 }, (_, index) =>
            index % 5 === 4
                ? { text: '、', wordId: null }
                : { ...word('魔法'), unknown: index % 3 === 0 }
        );
        const episode = Array.from({ length: 400 }, (_, index) => ({
            id: `line-${String(index)}`,
            sentences: [{ id: `s-${String(index)}`, tokens }]
        }));
        const start = performance.now();

        const { container } = render(<ReaderText layout="lines" blocks={episode} colorByJlpt />);
        await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));
        const elapsed = performance.now() - start;

        // The 300 ms budget of docs/quality-targets.md holds on the reference machine's production build; this prints the number.
        console.warn(`Reader text, 400 Lines: ${elapsed.toFixed(0)} ms to the first frame`);
        expect(container.querySelectorAll('[data-token]')).toHaveLength(6400);
    });
});
