import { type ReactNode, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { readerColorPresets, textSizeRange } from '@/components/patterns/reading-options';
import { ReaderText, type ReaderTextProps } from '@/components/patterns/reader-text';
import { SidePanel } from '@/components/patterns/side-panel';
import { focusKnown } from '@/lib/focus-known';
import { useReadingOptions } from '@/lib/reading-options';
import { useShortcut } from '@/lib/use-shortcut';
import { useWidth } from '@/lib/use-width';

// px, as the measure gives it: the content of a 2560 px window and wider.
const ultrawideWidth = 2200;

const presets = new Map<string, { text: string; background: string; scheme: 'light' | 'dark' }>(
    readerColorPresets.map(preset => [preset.id, preset])
);

const linear = (channel: number) => {
    const value = channel / 255;

    return value <= 0.040_45 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

// A custom background is dark when its relative luminance is under 0.179, where black and white
// text have the same contrast on it.
function schemeOf(hex: string): 'light' | 'dark' {
    const value = Number.parseInt(hex.slice(1), 16);
    const luminance =
        0.2126 * linear((value >> 16) & 255) +
        0.7152 * linear((value >> 8) & 255) +
        0.0722 * linear(value & 255);

    return luminance < 0.179 ? 'dark' : 'light';
}

const lengths = (blocks: ReaderTextProps['blocks']) =>
    blocks.flatMap(({ sentences }) =>
        sentences.flatMap(({ tokens }) => tokens.map(({ text }) => text.length))
    );

/** The position in `to` of what stands at a position in `from`: the same text, cut into other words. */
function samePlace(
    from: ReaderTextProps['blocks'],
    to: ReaderTextProps['blocks'],
    position: number
) {
    let left = lengths(from)
        .slice(0, position)
        .reduce((sum, length) => sum + length, 0);
    const found = lengths(to).findIndex(length => {
        left -= length;

        return left < 0;
    });

    return found === -1 ? null : found;
}

/** The text of a Source as Reading options draw it, with the Word detail beside it. */
export function ReaderView({
    layout,
    detail,
    onCloseDetail,
    aside,
    textOnly = false,
    onOpenWord,
    onOpenPattern,
    ...text
}: Pick<
    ReaderTextProps,
    | 'layout'
    | 'blocks'
    | 'popover'
    | 'selection'
    | 'onSelectRange'
    | 'onOpenWord'
    | 'onOpenPattern'
    | 'onClosePopover'
    | 'shortcuts'
> & {
    /** Leaves out Play and the JLPT colors, for a Source that has no audio and no levels yet. */
    textOnly?: boolean;
    /** The Word detail of the open word, or null while none is open. */
    detail: ReactNode;
    onCloseDetail: () => void;
    /** Stands beside the text where an ultrawide window has room for it. */
    aside?: ReactNode;
}) {
    const { t } = useTranslation();
    const [options, setOptions] = useReadingOptions();
    const [focused, setFocused] = useState<number | null>(null);
    const [placed, setPlaced] = useState(text.blocks);
    // A Compound that comes or goes moves the words after it.
    if (placed !== text.blocks) {
        setPlaced(text.blocks);
        setFocused(focused === null ? null : samePlace(placed, text.blocks, focused));
    }
    const [playing, setPlaying] = useState<string | null>(null);
    const root = useRef<HTMLDivElement>(null);
    const width = useWidth(root);
    // An ultrawide window has room for the unknown words beside the text, with the detail docked.
    const ultrawide = width !== undefined && width >= ultrawideWidth;
    const colors =
        options.colors === 'custom'
            ? {
                  text: options.customText,
                  background: options.customBackground,
                  scheme: schemeOf(options.customBackground)
              }
            : presets.get(options.colors);
    const textSize = (step: number) => {
        const next = Math.round((options.textSize + step) * 10) / 10;

        setOptions({ textSize: Math.min(textSizeRange.max, Math.max(textSizeRange.min, next)) });
    };

    // The keys Reading options shows beside its switches, and ⌘ + and ⌘ − for the text size.
    useShortcut({
        'u': () => {
            setOptions({ highlightUnknown: !options.highlightUnknown });
        },
        ...(textOnly
            ? {}
            : {
                  j: () => {
                      setOptions({ jlptColors: !options.jlptColors });
                  }
              }),
        'n': () => {
            setOptions({ lineNumbers: !options.lineNumbers });
        },
        // ⌘ + is ⌘ = on most layouts, ⌘ ⇧ = on some, and its own key on others and the numpad.
        'Mod+=': () => {
            textSize(textSizeRange.step);
        },
        'Mod+Shift+=': () => {
            textSize(textSizeRange.step);
        },
        'Mod++': () => {
            textSize(textSizeRange.step);
        },
        'Mod+Shift++': () => {
            textSize(textSizeRange.step);
        },
        'Mod+-': () => {
            textSize(-textSizeRange.step);
        }
    });

    return (
        <div ref={root} className="relative flex min-h-0 flex-1">
            <div
                // The text keeps its own 40 px gutter for the play buttons and line numbers.
                // A color set brings its own scheme, so the marks keep their contrast on it.
                className={`min-w-0 flex-1 overflow-y-auto py-8 pr-12 pl-2 ${colors?.scheme ?? ''}`}
                style={colors === undefined ? undefined : { background: colors.background }}
            >
                <ReaderText
                    {...text}
                    className="max-w-[34em]"
                    layout={layout}
                    fontSize={1.5 * options.textSize}
                    font={options.font}
                    lineSpacing={options.lineSpacing}
                    highlightUnknown={options.highlightUnknown}
                    colorByJlpt={options.jlptColors && !textOnly}
                    // Lines always show their numbers, as the canvas draws them; prose follows the option.
                    lineNumbers={layout === 'lines' || options.lineNumbers}
                    colors={colors}
                    focusedToken={focused}
                    playingId={playing}
                    onFocusToken={setFocused}
                    onOpenWord={(wordId, position) => {
                        setFocused(position);
                        onOpenWord?.(wordId, position);
                    }}
                    onOpenPattern={(patternId, position) => {
                        setFocused(position);
                        onOpenPattern?.(patternId, position);
                    }}
                    // shortcut: no audio; the Sentence only shows as playing, until the Audio feature plays it.
                    onPlay={
                        textOnly
                            ? undefined
                            : id => {
                                  setPlaying(current => (current === id ? null : id));
                              }
                    }
                />
            </div>
            {ultrawide ? aside : null}
            <SidePanel
                mode={ultrawide ? 'docked' : 'over'}
                open={detail !== null}
                onClose={onCloseDetail}
                initialFocus={focusKnown}
                // To the word that is open now, which may not be the one that opened the panel;
                // focus the learner moved into the page stays there.
                finalFocus={() => {
                    const active = document.activeElement;

                    if (
                        active !== null &&
                        active !== document.body &&
                        active.closest('[role="dialog"]') === null
                    ) {
                        return false;
                    }

                    return (
                        document.querySelector<HTMLElement>(`[data-token="${String(focused)}"]`) ??
                        true
                    );
                }}
                aria-label={t('wordView.detail')}
            >
                {detail}
            </SidePanel>
        </div>
    );
}
