import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { type ReaderBlock, ReaderText, type ReaderTextProps, type TokenRange } from './reader-text';

const word = (text: string) => ({ text, wordId: text });
const frame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));

// 0 旅, 1 の, 2 村, 3 。 | 4 雪, 5 が, 6 降る, 7 。
const blocks: ReaderBlock[] = [
    {
        id: 'l1',
        sentences: [
            {
                id: 's1',
                tokens: [
                    word('旅'),
                    word('の'),
                    { ...word('村'), unknown: true, jlpt: 3 },
                    { text: '。', wordId: null }
                ]
            }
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

    it.each(['lines', 'prose'] as const)(
        'moves Up and Down to the nearest word on the next line, in %s',
        async layout => {
            render(<Reader layout={layout} />);

            await userEvent.click(screen.getByRole('button', { name: '村' }));
            await userEvent.keyboard('{ArrowDown}');
            expect(screen.getByRole('button', { name: '降る' })).toHaveFocus();

            await userEvent.keyboard('{ArrowUp}');
            expect(screen.getByRole('button', { name: '村' })).toHaveFocus();
        }
    );

    it('runs the keys of the feature and names them and the marks on each word', async () => {
        const onKnown = vi.fn<(position: number) => void>();
        const onClick = vi.fn<(...args: unknown[]) => void>();
        const ref = { current: null as HTMLDivElement | null };

        render(
            <Reader
                ref={ref}
                colorByJlpt
                playingId="l1"
                shortcuts={{ k: onKnown }}
                onClick={onClick}
            />
        );
        const village = screen.getByRole('button', { name: '村' });

        expect(village).toHaveAccessibleDescription('Unknown, JLPT N3');
        expect(village).toHaveAttribute('aria-keyshortcuts', 'Shift+P K');
        expect(screen.getByRole('button', { name: '旅' })).not.toHaveAttribute('aria-description');
        expect(screen.getByRole('button', { name: 'Pause line', pressed: true })).toBeVisible();

        await userEvent.click(village);
        await userEvent.keyboard('k');

        expect(onKnown).toHaveBeenCalledWith(2);
        expect(onClick).toHaveBeenCalledOnce();
        expect(ref.current).toContainElement(village);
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

    it('measures the first frame and one arrow key of an episode of 400 Lines', async () => {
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

        const { container } = render(<Reader blocks={episode} colorByJlpt />);
        await frame();
        const first = performance.now() - start;

        let keyDown = 0;
        const onKeyDown = () => {
            keyDown = performance.now();
        };

        window.addEventListener('keydown', onKeyDown, { capture: true });
        // The first arrow warms up; the second one is measured.
        await userEvent.keyboard('{Tab}{ArrowRight}');
        await frame();
        await userEvent.keyboard('{ArrowRight}');
        await frame();
        const arrow = performance.now() - keyDown;

        window.removeEventListener('keydown', onKeyDown, { capture: true });

        // The budgets of docs/quality-targets.md hold on the reference machine's production build; this prints the numbers.
        console.warn(
            `Reader text, 400 Lines (dev build, not the budget): ${first.toFixed(0)} ms to the first frame, ${arrow.toFixed(0)} ms for one arrow key`
        );
        expect(container.querySelectorAll('[data-token]')).toHaveLength(6400);
        expect(container.querySelector('[data-token="2"]')).toHaveFocus();
    });
});
