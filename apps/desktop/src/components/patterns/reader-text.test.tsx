import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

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

    it('runs a key of the feature once while the learner holds it', async () => {
        const onKnown = vi.fn<(position: number) => void>();
        render(<Reader shortcuts={{ k: onKnown }} />);

        await userEvent.click(screen.getByRole('button', { name: '村' }));
        await userEvent.keyboard('{k>5/}');

        expect(onKnown).toHaveBeenCalledExactlyOnceWith(2);
    });

    it('offers no play button or key without a player', async () => {
        render(<Reader />);

        await userEvent.click(screen.getByRole('button', { name: '村' }));

        expect(screen.queryByRole('button', { name: /^Play/ })).toBeNull();
        expect(screen.getByRole('button', { name: '村' }).getAttribute('aria-keyshortcuts')).toBe(
            null
        );
    });

    it('runs the keys of the feature and names them and the marks on each word', async () => {
        const onKnown = vi.fn<(position: number) => void>();
        const onClick = vi.fn<(...args: unknown[]) => void>();
        const ref = { current: null as HTMLDivElement | null };

        render(
            <Reader
                onPlay={() => undefined}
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

    it('paints the first screen of 400 Lines at once and keeps the keys working while the rest renders', async () => {
        const tokens = Array.from({ length: 20 }, (_, index) =>
            index % 5 === 4
                ? { text: '、', wordId: null }
                : { ...word('魔法'), unknown: index % 3 === 0 }
        );
        const episode = Array.from({ length: 400 }, (_, index) => ({
            id: `line-${String(index)}`,
            sentences: [{ id: `s-${String(index)}`, tokens }]
        }));
        // Outside act(), which would run the background render to the end before it returns.
        const actEnvironment = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
        const container = document.body.appendChild(document.createElement('div'));
        const root = createRoot(container);

        Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', false);
        onTestFinished(() => {
            root.unmount();
            container.remove();
            Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', actEnvironment);
        });
        const start = performance.now();

        root.render(<Reader blocks={episode} colorByJlpt />);
        await frame();
        const first = performance.now() - start;
        const words = () => container.querySelectorAll('[data-token]').length;

        expect(words()).toBeGreaterThan(0);
        expect(words()).toBeLessThan(6400);

        await userEvent.keyboard('{Tab}{ArrowRight}');
        expect(container.querySelector('[data-token="1"]')).toHaveFocus();

        // The background render restarts after each key and runs slowly on a loaded machine.
        await expect.poll(words, { timeout: 10_000 }).toBe(6400);
        const all = performance.now() - start;

        let keyDown = 0;
        const onKeyDown = () => {
            keyDown = performance.now();
        };

        window.addEventListener('keydown', onKeyDown, { capture: true });
        await userEvent.keyboard('{ArrowRight}');
        await frame();
        const arrow = performance.now() - keyDown;

        window.removeEventListener('keydown', onKeyDown, { capture: true });

        // The budgets of docs/quality-targets.md hold on the reference machine's production build; this prints the numbers.
        console.warn(
            `Reader text, 400 Lines (dev build, not the budget): ${first.toFixed(0)} ms to the first frame, ${all.toFixed(0)} ms to every Line, ${arrow.toFixed(0)} ms for one arrow key`
        );
        expect(container.querySelector('[data-token="2"]')).toHaveFocus();
    });
});
