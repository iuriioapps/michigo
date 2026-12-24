import { Pause, Play } from 'lucide-react';
import {
    type ComponentProps,
    Fragment,
    memo,
    type MouseEvent,
    type PointerEvent,
    type ReactNode,
    useCallback,
    useDeferredValue,
    useLayoutEffect,
    useMemo,
    useRef,
    useState
} from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import * as Popover from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useShortcut } from '@/lib/use-shortcut';

export type JlptLevel = 1 | 2 | 3 | 4 | 5;

/** A likely name has no field: it draws no mark in the text (#51, Q6). */
export interface ReaderToken {
    text: string;
    /** `null` for punctuation and other plain text, which is not clickable. */
    wordId: string | null;
    unknown?: boolean;
    unrecognized?: boolean;
    stopword?: boolean;
    patternIds?: readonly string[];
    jlpt?: JlptLevel | null;
}

export interface ReaderSentence {
    id: string;
    tokens: readonly ReaderToken[];
}

/** A paragraph in the prose layout, a Line in the Lines layout. */
export interface ReaderBlock {
    id: string;
    sentences: readonly ReaderSentence[];
}

/** Token positions count every token in reading order, from 0 at the first. */
export interface TokenRange {
    anchor: number;
    focus: number;
}

export interface ReaderPopover {
    /** A pattern popover hangs from the focused word, a Compound one from the selection. */
    kind: 'pattern' | 'compound';
    label: string;
    content: ReactNode;
}

export interface ReaderTextProps extends Omit<
    ComponentProps<'div'>,
    'children' | 'onPlay' | 'popover'
> {
    layout: 'prose' | 'lines';
    blocks: readonly ReaderBlock[];
    /** In rem. */
    fontSize?: number;
    font?: keyof typeof fonts;
    /** Prose only: Lines keep the row height of a table. */
    lineSpacing?: keyof typeof spacings;
    highlightUnknown?: boolean;
    colorByJlpt?: boolean;
    lineNumbers?: boolean;
    /** A Reading options color set; the theme colors without one. */
    colors?: { text: string; background: string };
    focusedToken?: number | null;
    selection?: TokenRange | null;
    /** The Sentence (prose) or Line (Lines) that plays. */
    playingId?: string | null;
    popover?: ReaderPopover | null;
    onFocusToken?: (position: number) => void;
    onOpenWord?: (wordId: string, position: number) => void;
    onOpenPattern?: (patternId: string, position: number) => void;
    onSelectRange?: (range: TokenRange | null) => void;
    /** Gets the Sentence id in prose and the Line id in Lines. Without it, nothing offers to play. */
    onPlay?: (id: string) => void;
    onClosePopover?: () => void;
    /**
     * Keys of the feature (`k`, `l`, `q`, `p`) in the `useShortcut` form. Each acts on the
     * focused word and gets its position; the words announce them in `aria-keyshortcuts`.
     */
    shortcuts?: Partial<Record<string, (position: number) => void>>;
}

const fonts = { mincho: 'font-read', gothic: 'font-gothic' } as const;
const spacings = {
    tight: 'leading-[1.8]',
    normal: 'leading-[2.2]',
    loose: 'leading-[2.6]'
} as const;

// Each line stops 2 px short of both ends, so neighbors that share a color still show a break.
const word =
    'cursor-pointer rounded-[2px] pb-1 leading-[1.45] box-decoration-clone bg-no-repeat ' +
    'bg-position-[2px_100%] hover:bg-muted';

const lines = {
    pattern:
        'bg-[image:linear-gradient(to_bottom,var(--color-warning-line)_0_1.5px,transparent_1.5px_2.5px,var(--color-warning-line)_2.5px_4px)] ' +
        'bg-size-[calc(100%-4px)_4px] hover:bg-size-[calc(100%-4px)_5px] ' +
        'hover:bg-[image:linear-gradient(to_bottom,var(--color-warning-line)_0_2px,transparent_2px_3px,var(--color-warning-line)_3px_5px)]',
    unrecognized:
        'bg-[image:repeating-linear-gradient(90deg,var(--color-fg-muted)_0_4px,transparent_4px_7px)] ' +
        'bg-size-[calc(100%-4px)_1.5px] hover:bg-size-[calc(100%-4px)_3px]',
    0: 'bg-[image:linear-gradient(var(--ul-neutral),var(--ul-neutral))] bg-size-[calc(100%-4px)_1.5px] hover:bg-size-[calc(100%-4px)_3px]',
    5: 'bg-[image:linear-gradient(var(--jl5),var(--jl5))] bg-size-[calc(100%-4px)_2px] hover:bg-size-[calc(100%-4px)_3px]',
    4: 'bg-[image:linear-gradient(var(--jl4),var(--jl4))] bg-size-[calc(100%-4px)_2px] hover:bg-size-[calc(100%-4px)_3px]',
    3: 'bg-[image:linear-gradient(var(--jl3),var(--jl3))] bg-size-[calc(100%-4px)_2px] hover:bg-size-[calc(100%-4px)_3px]',
    2: 'bg-[image:linear-gradient(var(--jl2),var(--jl2))] bg-size-[calc(100%-4px)_2px] hover:bg-size-[calc(100%-4px)_3px]',
    1: 'bg-[image:linear-gradient(var(--jl1),var(--jl1))] bg-size-[calc(100%-4px)_2px] hover:bg-size-[calc(100%-4px)_3px]'
} as const;

const unknownFill = 'bg-mark shadow-[0_0_0_2px_var(--mark-bg)]';
const focused = 'outline-2 outline-offset-2 outline-focus';
// Drawn from the range in props, so it stays when the window loses the focus.
const selected = `rounded-[3px] bg-mark box-decoration-clone ${focused}`;

// Content-visibility skips layout of the blocks off screen (docs/research/reader-and-layout.md).
const blockClasses = '[content-visibility:auto] [contain-intrinsic-size:auto_none_auto_3lh]';

// About a tall window of text in either layout; the rest renders after the first paint.
const FIRST_SCREEN_TOKENS = 1000;

function firstScreen(blocks: readonly ReaderBlock[]) {
    let tokens = 0;

    for (const [index, { sentences }] of blocks.entries()) {
        tokens += sentences.reduce((sum, sentence) => sum + sentence.tokens.length, 0);
        if (tokens > FIRST_SCREEN_TOKENS) {
            return blocks.slice(0, index + 1);
        }
    }

    return blocks;
}

function tokenOf(target: EventTarget | null): number | null {
    const element =
        target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
    const token = element?.closest<HTMLElement>('[data-token]');

    return token?.dataset.token === undefined ? null : Number(token.dataset.token);
}

function tokenElement(root: HTMLElement | null, position: number | null | undefined) {
    return position === null || position === undefined
        ? null
        : (root?.querySelector<HTMLElement>(`[data-token="${position}"]`) ?? null);
}

// Up and Down go to the word nearest in x on the previous or next visual line, in both layouts.
function nearestOnNextLine(root: HTMLElement, from: number, direction: 1 | -1) {
    const all = [...root.querySelectorAll<HTMLElement>('[data-token]')];
    const index = all.findIndex(element => element.dataset.token === String(from));
    const here = all[index]?.getBoundingClientRect();

    if (here === undefined) {
        return undefined;
    }
    const x = here.left + here.width / 2;
    let line: number | null = null;
    let best: { distance: number; position: number } | null = null;

    for (let at = index + direction; ; at += direction) {
        const element = all[at];

        if (element === undefined) {
            break;
        }
        const rect = element.getBoundingClientRect();
        const y = rect.top + rect.height / 2;

        if (line === null) {
            if (Math.abs(y - (here.top + here.height / 2)) < here.height / 2) {
                continue;
            }
            line = y;
        }
        if (Math.abs(y - line) >= rect.height / 2) {
            break;
        }
        const distance = Math.max(rect.left - x, x - rect.right, 0);

        if (best === null || distance < best.distance) {
            best = { distance, position: Number(element.dataset.token) };
        }
    }

    return best?.position;
}

// Keys act only on a focused word, so a clicked play button keeps Enter and Space.
function onWord(run: (position: number, root: HTMLElement) => void) {
    return (event: KeyboardEvent): boolean | void => {
        const position = tokenOf(event.target);

        if (position === null || !(event.currentTarget instanceof HTMLElement)) {
            return false;
        }
        run(position, event.currentTarget);
    };
}

// `aria-keyshortcuts` names a letter key in capitals: `Shift+p` becomes `Shift+P`.
const ariaKey = (key: string) => key.replace(/(?<=^|\+)[a-z]$/, letter => letter.toUpperCase());

interface BlockProps {
    layout: ReaderTextProps['layout'];
    block: ReaderBlock;
    index: number;
    /** The position of the block's first token. */
    start: number;
    /** These are `null`, or `-1` for the range, when they fall outside the block. */
    focused: number | null;
    tabStop: number | null;
    from: number;
    to: number;
    playingId: string | null;
    hoveredId: string | null;
    highlightUnknown: boolean;
    colorByJlpt: boolean;
    lineNumbers: boolean;
    keyShortcuts: string | undefined;
    playable: boolean;
    list: Intl.ListFormat;
    onHover: (id: string | null) => void;
}

/**
 * One paragraph or Line. Its props are plain values clipped to the block, so an arrow
 * key re-renders only the blocks whose focus, range, hover or playing state changed.
 */
const Block = memo(function Block({
    layout,
    block: { id, sentences },
    index,
    start,
    focused: focusedToken,
    tabStop,
    from,
    to,
    playingId,
    hoveredId,
    highlightUnknown,
    colorByJlpt,
    lineNumbers,
    keyShortcuts,
    playable,
    list,
    onHover
}: BlockProps) {
    const { t } = useTranslation();

    // Looked up once per block, not once per word.
    const names = t('patterns.readerText.marks', { returnObjects: true });

    const describe = (token: ReaderToken) => {
        const marks = [
            token.unknown && highlightUnknown ? names.unknown : '',
            colorByJlpt && token.jlpt
                ? t('patterns.readerText.marks.jlpt', { level: token.jlpt })
                : '',
            token.patternIds?.length ? names.pattern : '',
            token.unrecognized ? names.unrecognized : '',
            token.stopword ? names.stopword : ''
        ].filter(Boolean);

        // A list of one is the mark itself; skipping the formatter saves time on long Sources.
        return marks.length < 2 ? marks[0] : list.format(marks);
    };

    const renderToken = (token: ReaderToken, at: number) => {
        if (token.wordId === null) {
            return <Fragment key={at}>{token.text}</Fragment>;
        }
        const line =
            token.patternIds !== undefined && token.patternIds.length > 0
                ? lines.pattern
                : token.unrecognized
                  ? lines.unrecognized
                  : colorByJlpt
                    ? lines[token.jlpt ?? 0]
                    : '';

        return (
            <span
                key={at}
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a <button> is an inline-block, which switches off auto-phrase line breaks
                role="button"
                tabIndex={at === tabStop ? 0 : -1}
                data-token={at}
                // oxlint-disable-next-line jsx-a11y/role-supports-aria-props -- aria-description is global in ARIA 1.3, newer than the rule's table
                aria-description={describe(token)}
                aria-keyshortcuts={keyShortcuts}
                className={cn(
                    word,
                    line,
                    token.unknown && highlightUnknown ? unknownFill : '',
                    token.stopword ? 'text-muted' : '',
                    at === focusedToken && !(at >= from && at <= to) ? focused : ''
                )}
            >
                {token.text}
            </span>
        );
    };

    // The selected tokens of a Sentence share one outlined span, as a Compound reads as one.
    const renderTokens = (sentence: ReaderSentence, first: number) => {
        const out: ReactNode[] = [];
        let range: ReactNode[] = [];

        sentence.tokens.forEach((token, offset) => {
            const at = first + offset;

            if (at >= from && at <= to) {
                range.push(renderToken(token, at));

                return;
            }
            if (range.length > 0) {
                out.push(
                    <span key={`range-${at}`} className={selected}>
                        {range}
                    </span>
                );
                range = [];
            }
            out.push(renderToken(token, at));
        });
        if (range.length > 0) {
            out.push(
                <span key="range" className={selected}>
                    {range}
                </span>
            );
        }

        return out;
    };

    const playButton = (group: string, kind: 'sentence' | 'line') => {
        const playing = group === playingId;

        return (
            <Button
                icon={28}
                variant={playing ? 'primary' : 'default'}
                tabIndex={-1}
                data-play={group}
                aria-pressed={playing}
                aria-label={
                    kind === 'sentence'
                        ? t(
                              playing
                                  ? 'patterns.readerText.pauseSentence'
                                  : 'patterns.readerText.playSentence'
                          )
                        : t(
                              playing
                                  ? 'patterns.readerText.pauseLine'
                                  : 'patterns.readerText.playLine'
                          )
                }
            >
                {playing ? (
                    <Pause aria-hidden className="size-3.5" />
                ) : (
                    <Play aria-hidden className="size-3.5" />
                )}
            </Button>
        );
    };
    // A play button exists only for the hovered, focused or playing group: one Source has thousands.
    const shows = (group: string, holdsFocus: boolean) =>
        playable && (group === playingId || group === hoveredId || holdsFocus);

    // The first position of each Sentence; a block holds a few, so the sum per Sentence is cheap.
    const starts = sentences.map(
        (_, at) =>
            start + sentences.slice(0, at).reduce((sum, { tokens }) => sum + tokens.length, 0)
    );

    if (layout === 'prose') {
        return (
            // The play buttons sit in this block's own left padding, inside its paint containment.
            <p className={cn('relative pr-1 pl-10', blockClasses)}>
                {sentences.map((sentence, at) => {
                    const sentenceStart = starts[at] ?? start;
                    const end = sentenceStart + sentence.tokens.length;

                    return (
                        <span
                            key={sentence.id}
                            onPointerEnter={() => onHover(sentence.id)}
                            onPointerLeave={() => onHover(null)}
                        >
                            {shows(
                                sentence.id,
                                focusedToken !== null &&
                                    focusedToken >= sentenceStart &&
                                    focusedToken < end
                            ) ? (
                                <span className="absolute left-0">
                                    {playButton(sentence.id, 'sentence')}
                                </span>
                            ) : null}
                            <span
                                lang="ja"
                                className={
                                    sentence.id === playingId
                                        ? 'rounded-sm bg-accent box-decoration-clone'
                                        : ''
                                }
                            >
                                {renderTokens(sentence, sentenceStart)}
                            </span>
                        </span>
                    );
                })}
            </p>
        );
    }

    return (
        <div
            className={cn(
                'grid grid-cols-[2.5rem_1fr] gap-x-3 border-b border-base py-2 pr-3',
                id === playingId ? 'bg-accent' : '',
                blockClasses
            )}
            onPointerEnter={() => onHover(id)}
            onPointerLeave={() => onHover(null)}
        >
            <span className="grid h-lh items-center justify-items-end">
                {shows(id, focusedToken !== null) ? (
                    playButton(id, 'line')
                ) : lineNumbers ? (
                    <span className="font-sans text-sm leading-none text-muted tabular-nums">
                        {index + 1}
                    </span>
                ) : null}
            </span>
            <span lang="ja" className="whitespace-pre-line">
                {sentences.map((sentence, at) => (
                    <Fragment key={sentence.id}>
                        {renderTokens(sentence, starts[at] ?? start)}
                    </Fragment>
                ))}
            </span>
        </div>
    );
});

/**
 * The text of a Source with its word marks. Words are inline spans with `role="button"`
 * and one roving Tab stop, because buttons switch off `word-break: auto-phrase`.
 */
export function ReaderText({
    layout,
    blocks,
    fontSize = 1.5,
    font = 'mincho',
    lineSpacing = 'normal',
    highlightUnknown = true,
    colorByJlpt = false,
    lineNumbers = true,
    colors,
    focusedToken = null,
    selection = null,
    playingId = null,
    popover = null,
    shortcuts = {},
    onFocusToken,
    onOpenWord,
    onOpenPattern,
    onSelectRange,
    onPlay,
    onClosePopover,
    ref,
    onClick,
    onPointerDown,
    onPointerUp,
    onFocus,
    onBlur,
    className,
    style,
    ...props
}: ReaderTextProps) {
    const { t, i18n } = useTranslation();
    const rootRef = useRef<HTMLDivElement>(null);
    const popupRef = useRef<HTMLDivElement>(null);
    const pressedToken = useRef<number | null>(null);
    // Whether a word holds the focus. A word that a new range re-mounts drops the focus
    // without a blur, so `document.activeElement` alone would lose it.
    const focusInside = useRef(false);
    const [hoveredId, setHoveredId] = useState<string | null>(null);

    const setRoot = useCallback(
        (node: HTMLDivElement | null) => {
            rootRef.current = node;
            if (typeof ref === 'function') {
                return ref(node);
            }
            if (ref) {
                ref.current = node;
            }
        },
        [ref]
    );

    // A long Source paints its first screen at once, then renders the rest as a transition
    // that yields to input. shortcut: a word past the first screen cannot take the focus in
    // the first frame, so opening at a given Sentence (#47) waits for the full render.
    const shown = useDeferredValue(blocks, firstScreen(blocks));
    const { entries, spans, blockOf } = useMemo(() => {
        const all: { token: ReaderToken; sentenceId: string; blockId: string }[] = [];
        const ranges: { start: number; end: number }[] = [];
        const owner = new Map<string, string>();

        for (const { id: blockId, sentences } of shown) {
            const start = all.length;

            owner.set(blockId, blockId);
            for (const sentence of sentences) {
                owner.set(sentence.id, blockId);
                all.push(
                    ...sentence.tokens.map(token => ({ token, sentenceId: sentence.id, blockId }))
                );
            }
            ranges.push({ start, end: all.length });
        }

        return { entries: all, spans: ranges, blockOf: owner };
    }, [shown]);
    const words = useMemo(
        () => entries.flatMap((entry, position) => (entry.token.wordId === null ? [] : [position])),
        [entries]
    );
    const list = useMemo(
        () => new Intl.ListFormat(i18n.resolvedLanguage, { style: 'short', type: 'unit' }),
        [i18n.resolvedLanguage]
    );
    const tabStop = focusedToken ?? words[0] ?? null;
    const playable = onPlay !== undefined;
    const keyShortcuts =
        [...(playable ? ['Shift+p'] : []), ...Object.keys(shortcuts)].map(ariaKey).join(' ') ||
        undefined;

    const groupOf = (position: number) => {
        const entry = entries[position];

        return layout === 'lines' ? entry?.blockId : entry?.sentenceId;
    };

    const step = (from: number, direction: 1 | -1) => words[words.indexOf(from) + direction];

    const open = (position: number) => {
        const token = entries[position]?.token;
        const patternId = token?.patternIds?.[0];

        if (patternId !== undefined) {
            onOpenPattern?.(patternId, position);
        } else if (token?.wordId) {
            onOpenWord?.(token.wordId, position);
        }
    };
    const move = (position: number | undefined) => {
        if (position === undefined) {
            return;
        }
        if (selection !== null) {
            onSelectRange?.(null);
        }
        onFocusToken?.(position);
    };
    const extend = (from: number, direction: 1 | -1) => {
        const next = step(selection?.focus ?? from, direction);

        if (next !== undefined) {
            onSelectRange?.({ anchor: selection?.anchor ?? from, focus: next });
            onFocusToken?.(next);
        }
    };
    const enter = (at: number) => {
        // The popover of a selection leaves the focus in the text, so that the selection can grow.
        if (popover?.kind === 'compound') {
            popupRef.current?.querySelector('input')?.focus();
        } else {
            open(at);
        }
    };
    const vertical = (direction: 1 | -1) =>
        onWord((at, root) => move(nearestOnNextLine(root, at, direction)));

    useShortcut(
        {
            ...Object.fromEntries(
                Object.entries(shortcuts).map(([key, run]) => {
                    const act = onWord(at => run?.(at));

                    // A held key acts once: a toggle would flip until the learner lets go.
                    return [key, (event: KeyboardEvent) => (event.repeat ? true : act(event))];
                })
            ),
            'ArrowRight': onWord(at => move(step(at, 1))),
            'ArrowLeft': onWord(at => move(step(at, -1))),
            'ArrowDown': vertical(1),
            'ArrowUp': vertical(-1),
            'Shift+ArrowRight': onWord(at => extend(at, 1)),
            'Shift+ArrowLeft': onWord(at => extend(at, -1)),
            // oxlint-disable-next-line react/refs -- the popup is only read when the key is pressed.
            'Enter': onWord(enter),
            'Space': onWord(open),
            'Shift+p': onWord(at => {
                const id = groupOf(at);

                if (id !== undefined) {
                    onPlay?.(id);
                }
            }),
            ...(selection === null ? {} : { Escape: onWord(() => onSelectRange?.(null)) })
        },
        rootRef
    );

    const rangeAnchor = selection?.anchor;
    const rangeFocus = selection?.focus;

    // Arrow keys change the focused position through the caller; focus follows it here.
    useLayoutEffect(() => {
        if (focusInside.current) {
            tokenElement(rootRef.current, focusedToken)?.focus();
        }
        // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new range re-mounts the words it wraps, and the focused one needs its focus back
    }, [focusedToken, rangeAnchor, rangeFocus]);

    // The native selection mirrors the range in whole words, so ⌘C copies it.
    useLayoutEffect(() => {
        const native = getSelection();
        const root = rootRef.current;

        if (native === null || root === null) {
            return;
        }
        if (rangeAnchor === undefined || rangeFocus === undefined) {
            if (native.anchorNode !== null && root.contains(native.anchorNode)) {
                native.removeAllRanges();
            }

            return;
        }
        const anchor = tokenElement(root, rangeAnchor);
        const end = tokenElement(root, rangeFocus);

        if (anchor !== null && end !== null) {
            const forward = rangeAnchor <= rangeFocus;

            native.setBaseAndExtent(
                anchor,
                forward ? 0 : anchor.childNodes.length,
                end,
                forward ? end.childNodes.length : 0
            );
        }
    }, [rangeAnchor, rangeFocus]);

    /** A press left the text without the focus. The effect above follows the focused position from here. */
    const focusWord = (position: number) => {
        focusInside.current = true;
        tokenElement(rootRef.current, position)?.focus({ preventScroll: true });
    };

    const handleClick = (event: MouseEvent<HTMLDivElement>) => {
        onClick?.(event);
        const play =
            event.target instanceof Element
                ? event.target.closest<HTMLElement>('[data-play]')?.dataset.play
                : undefined;

        if (play !== undefined) {
            onPlay?.(play);

            return;
        }
        const position = tokenOf(event.target);

        if (position === null) {
            return;
        }
        if (event.shiftKey && focusedToken !== null) {
            onSelectRange?.({ anchor: selection?.anchor ?? focusedToken, focus: position });
            onFocusToken?.(position);

            return;
        }
        // A drag inside one word ends in a click; the drag keeps its selection.
        if (getSelection()?.isCollapsed === false) {
            return;
        }
        focusWord(position);
        move(position);
        open(position);
    };

    // Chromium selects nothing from a drag that starts on a word of one character with a tabindex. So
    // the word has none while the pointer is down, and a click gives it the focus.
    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        onPointerDown?.(event);
        pressedToken.current = tokenOf(event.target);
        const pressed = tokenElement(rootRef.current, pressedToken.current);
        const tabIndex = pressed?.getAttribute('tabindex');

        if (event.button !== 0 || event.shiftKey || pressed === null || !tabIndex) {
            return;
        }
        const released = new AbortController();
        const restore = () => {
            released.abort();
            pressed.setAttribute('tabindex', tabIndex);
        };

        pressed.removeAttribute('tabindex');
        for (const end of ['pointerup', 'pointercancel', 'blur']) {
            window.addEventListener(end, restore, { capture: true, signal: released.signal });
        }
    };

    const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
        onPointerUp?.(event);
        const native = getSelection();

        // A shift-click extends from the focused word in onClick. Linux also extends the
        // native selection from the caret, which can start in the next word.
        if (event.shiftKey || native === null || native.isCollapsed) {
            return;
        }
        // The words under the pointer. The native selection leaves out a word that it covers by half.
        const anchor = pressedToken.current ?? tokenOf(native.anchorNode);
        const end = tokenOf(event.target) ?? tokenOf(native.focusNode);

        if (anchor !== null && end !== null) {
            onSelectRange?.({ anchor, focus: end });
            focusWord(end);
            onFocusToken?.(end);
        }
    };

    const anchorAt =
        popover?.kind === 'compound' && selection !== null
            ? Math.min(selection.anchor, selection.focus)
            : focusedToken;
    const low = selection === null ? -1 : Math.min(selection.anchor, selection.focus);
    const high = selection === null ? -1 : Math.max(selection.anchor, selection.focus);
    const own = (id: string | null, blockId: string) =>
        id !== null && blockOf.get(id) === blockId ? id : null;

    return (
        // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- clicks reach the words through this element, and their keys through useShortcut
        <div
            {...props}
            ref={setRoot}
            className={cn(
                'text-heading [overflow-wrap:anywhere] [font-feature-settings:normal] [line-break:strict] [word-break:auto-phrase]',
                fonts[font],
                layout === 'prose'
                    ? cn('flex flex-col gap-4', spacings[lineSpacing])
                    : 'leading-[1.7]',
                // The drawn range stands in for the native one, which stays for ⌘C.
                selection === null ? '' : 'selection:bg-transparent',
                className
            )}
            style={{
                fontSize: `${String(fontSize)}rem`,
                color: colors?.text,
                backgroundColor: colors?.background,
                ...style
            }}
            onClick={handleClick}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            // Focus events of the popover bubble here through its portal; only the words count.
            onFocus={event => {
                onFocus?.(event);
                focusInside.current = event.currentTarget.contains(event.target);
            }}
            onBlur={event => {
                onBlur?.(event);
                focusInside.current = event.currentTarget.contains(event.relatedTarget);
            }}
        >
            {layout === 'lines' ? (
                <div
                    aria-hidden
                    className="grid grid-cols-[2.5rem_1fr] gap-x-3 border-b border-strong py-2 pr-3 font-sans text-xs/normal font-medium text-muted"
                >
                    <span className="text-right">{t('patterns.readerText.lineColumn')}</span>
                    <span>{t('patterns.readerText.textColumn')}</span>
                </div>
            ) : null}
            {shown.map((block, index) => {
                const { start, end } = spans[index] ?? { start: 0, end: 0 };
                const inside = (position: number | null) =>
                    position !== null && position >= start && position < end ? position : null;
                const from = Math.max(low, start);
                const to = Math.min(high, end - 1);
                const hit = selection !== null && from <= to;

                return (
                    <Block
                        key={block.id}
                        layout={layout}
                        block={block}
                        index={index}
                        start={start}
                        focused={inside(focusedToken)}
                        tabStop={inside(tabStop)}
                        from={hit ? from : -1}
                        to={hit ? to : -1}
                        playingId={own(playingId, block.id)}
                        hoveredId={own(hoveredId, block.id)}
                        highlightUnknown={highlightUnknown}
                        colorByJlpt={colorByJlpt}
                        lineNumbers={lineNumbers}
                        keyShortcuts={keyShortcuts}
                        playable={playable}
                        list={list}
                        onHover={setHoveredId}
                    />
                );
            })}
            <Popover.Root
                open={popover !== null}
                onOpenChange={(isOpen, { event }) => {
                    // A Shift-click grows the selection.
                    if (!isOpen && !('shiftKey' in event && event.shiftKey)) {
                        onClosePopover?.();
                    }
                }}
            >
                {popover === null ? null : (
                    <Popover.Popup
                        size="compact"
                        anchor={() => tokenElement(rootRef.current, anchorAt)}
                        ref={popupRef}
                        initialFocus={popover.kind === 'compound' ? false : undefined}
                        finalFocus={() => tokenElement(rootRef.current, focusedToken)}
                        aria-label={popover.label}
                        className="w-85"
                    >
                        {popover.content}
                    </Popover.Popup>
                )}
            </Popover.Root>
        </div>
    );
}
