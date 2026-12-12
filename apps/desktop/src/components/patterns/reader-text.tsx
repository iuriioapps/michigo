import { Play } from 'lucide-react';
import {
    type ComponentProps,
    Fragment,
    type MouseEvent,
    type PointerEvent,
    type ReactNode,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef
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
    fontSize?: number;
    font?: keyof typeof fonts;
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
    /** Gets the Sentence id in prose and the Line id in Lines. */
    onPlay?: (id: string) => void;
    onClosePopover?: () => void;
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

// A play button shows while its Sentence or Line is hovered or holds the focus.
const reveal = {
    s: 'invisible group-hover/s:visible group-focus-within/s:visible',
    l: 'invisible group-hover/l:visible group-focus-within/l:visible'
} as const;

const unknownFill = 'bg-mark shadow-[0_0_0_2px_var(--mark-bg)]';
const focused = 'outline-2 outline-offset-2 outline-focus';

// Content-visibility skips layout of the blocks off screen (docs/research/reader-and-layout.md).
const block = '[content-visibility:auto] [contain-intrinsic-size:auto_none_auto_3lh]';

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

// Keys act only on a focused word, so a clicked play button keeps Enter and Space.
function onWord(run: (position: number) => void) {
    return (event: KeyboardEvent): boolean | void => {
        const position = tokenOf(event.target);

        if (position === null) {
            return false;
        }
        run(position);
    };
}

/**
 * The text of a Source with its word marks. Words are inline spans with `role="button"`
 * and one roving Tab stop, because buttons switch off `word-break: auto-phrase`.
 */
export function ReaderText({
    layout,
    blocks,
    fontSize = 22,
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
    onFocusToken,
    onOpenWord,
    onOpenPattern,
    onSelectRange,
    onPlay,
    onClosePopover,
    className,
    style,
    ...props
}: ReaderTextProps) {
    const { t } = useTranslation();
    const rootRef = useRef<HTMLDivElement>(null);

    const { entries, starts } = useMemo(() => {
        const all: { token: ReaderToken; sentenceId: string; blockId: string }[] = [];
        const first = new Map<ReaderSentence, number>();

        for (const { id: blockId, sentences } of blocks) {
            for (const sentence of sentences) {
                first.set(sentence, all.length);
                all.push(
                    ...sentence.tokens.map(token => ({ token, sentenceId: sentence.id, blockId }))
                );
            }
        }

        return { entries: all, starts: first };
    }, [blocks]);
    const words = useMemo(
        () => entries.flatMap((entry, position) => (entry.token.wordId === null ? [] : [position])),
        [entries]
    );
    const tabStop = focusedToken ?? words[0];

    const groupOf = (position: number) => {
        const entry = entries[position];

        return layout === 'lines' ? entry?.blockId : entry?.sentenceId;
    };

    const step = (from: number, direction: 1 | -1) => words[words.indexOf(from) + direction];
    // Up and Down go to the first word of the previous or next Sentence (prose) or Line.
    const stepGroup = (from: number, direction: 1 | -1) => {
        const group = groupOf(from);
        let index = words.indexOf(from);

        while (words[index] !== undefined && groupOf(words[index] ?? 0) === group) {
            index += direction;
        }
        if (direction === -1) {
            const target = groupOf(words[index] ?? 0);

            while (index > 0 && groupOf(words[index - 1] ?? 0) === target) {
                index -= 1;
            }
        }

        return words[index];
    };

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

    useShortcut(
        {
            'ArrowRight': onWord(at => move(step(at, 1))),
            'ArrowLeft': onWord(at => move(step(at, -1))),
            'ArrowDown': onWord(at => move(stepGroup(at, 1))),
            'ArrowUp': onWord(at => move(stepGroup(at, -1))),
            'Shift+ArrowRight': onWord(at => extend(at, 1)),
            'Shift+ArrowLeft': onWord(at => extend(at, -1)),
            'Enter': onWord(open),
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

    // Arrow keys change the focused position through the caller; focus follows it here.
    useEffect(() => {
        const root = rootRef.current;

        if (root?.contains(document.activeElement) === true) {
            tokenElement(root, focusedToken)?.focus();
        }
    }, [focusedToken]);

    // The native selection mirrors the range in whole words, so a drag snaps and ⌘C copies it.
    const rangeAnchor = selection?.anchor;
    const rangeFocus = selection?.focus;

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

    const onClick = (event: MouseEvent<HTMLDivElement>) => {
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
        move(position);
        open(position);
    };

    const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
        const native = getSelection();

        // A shift-click extends from the focused word in onClick. Linux also extends the
        // native selection from the caret, which can start in the next word.
        if (event.shiftKey || native === null || native.isCollapsed) {
            return;
        }
        const anchor = tokenOf(native.anchorNode);
        const end = tokenOf(native.focusNode);

        if (anchor !== null && end !== null) {
            onSelectRange?.({ anchor, focus: end });
        }
    };

    const renderTokens = (sentence: ReaderSentence) => {
        const start = starts.get(sentence) ?? 0;

        return sentence.tokens.map((token, index) => {
            const at = start + index;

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
                    className={cn(
                        word,
                        line,
                        token.unknown && highlightUnknown ? unknownFill : '',
                        token.stopword ? 'text-muted' : '',
                        at === focusedToken ? focused : ''
                    )}
                >
                    {token.text}
                </span>
            );
        });
    };

    const playButton = (id: string, label: string) => (
        <Button
            icon={28}
            variant={id === playingId ? 'primary' : 'default'}
            tabIndex={-1}
            aria-label={label}
            aria-keyshortcuts="Shift+P"
            onClick={() => onPlay?.(id)}
        >
            <Play aria-hidden className="size-3.5" />
        </Button>
    );
    const shown = (id: string, group: keyof typeof reveal) =>
        id === playingId ? 'visible' : reveal[group];

    const anchorAt =
        popover?.kind === 'compound' && selection !== null
            ? Math.min(selection.anchor, selection.focus)
            : focusedToken;

    return (
        // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- clicks reach the words through this element, and their keys through useShortcut
        <div
            ref={rootRef}
            lang="ja"
            className={cn(
                'text-heading [overflow-wrap:anywhere] [font-feature-settings:normal] [line-break:strict] [word-break:auto-phrase]',
                fonts[font],
                spacings[lineSpacing],
                layout === 'prose' ? 'flex flex-col gap-3' : '',
                className
            )}
            style={{ fontSize, color: colors?.text, backgroundColor: colors?.background, ...style }}
            onClick={onClick}
            onPointerUp={onPointerUp}
            {...props}
        >
            {layout === 'prose'
                ? blocks.map(({ id, sentences }) => (
                      // The play buttons sit in this block's own left padding, inside its paint containment.
                      <p key={id} className={cn('relative pr-1 pl-10', block)}>
                          {sentences.map(sentence => (
                              <span
                                  key={sentence.id}
                                  className={cn(
                                      'group/s',
                                      sentence.id === playingId
                                          ? 'rounded-sm bg-accent box-decoration-clone'
                                          : ''
                                  )}
                              >
                                  <span className={cn('absolute left-0', shown(sentence.id, 's'))}>
                                      {playButton(
                                          sentence.id,
                                          t('patterns.readerText.playSentence')
                                      )}
                                  </span>
                                  {renderTokens(sentence)}
                              </span>
                          ))}
                      </p>
                  ))
                : blocks.map(({ id, sentences }, index) => (
                      <div
                          key={id}
                          className={cn(
                              'group/l grid grid-cols-[2.5rem_1fr] gap-x-3 border-b border-base py-2 pr-3',
                              id === playingId ? 'bg-accent' : '',
                              block
                          )}
                      >
                          <span className="grid h-lh items-center justify-items-end">
                              {lineNumbers ? (
                                  <span
                                      className={cn(
                                          'font-sans text-[13px] leading-none text-muted tabular-nums [grid-area:1/1]',
                                          id === playingId
                                              ? 'invisible'
                                              : 'group-focus-within/l:invisible group-hover/l:invisible'
                                      )}
                                  >
                                      {index + 1}
                                  </span>
                              ) : null}
                              <span className={cn('[grid-area:1/1]', shown(id, 'l'))}>
                                  {playButton(id, t('patterns.readerText.playLine'))}
                              </span>
                          </span>
                          <span>{sentences.map(renderTokens)}</span>
                      </div>
                  ))}
            <Popover.Root
                open={popover !== null}
                onOpenChange={isOpen => {
                    if (!isOpen) {
                        onClosePopover?.();
                    }
                }}
            >
                {popover === null ? null : (
                    <Popover.Popup
                        size="compact"
                        anchor={() => tokenElement(rootRef.current, anchorAt)}
                        finalFocus={() => tokenElement(rootRef.current, focusedToken)}
                        aria-label={popover.label}
                        className="w-[340px]"
                    >
                        {popover.content}
                    </Popover.Popup>
                )}
            </Popover.Root>
        </div>
    );
}
