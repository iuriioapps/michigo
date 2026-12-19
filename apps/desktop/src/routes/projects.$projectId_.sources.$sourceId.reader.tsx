import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { readerColorPresets, textSizeRange } from '@/components/patterns/reading-options';
import { ReaderText, type ReaderBlock } from '@/components/patterns/reader-text';
import { SidePanel } from '@/components/patterns/side-panel';
import { WordDetail } from '@/components/patterns/word-detail';
import { fakePattern, patternCount } from '@/fake/grammar';
import { lineBlocks, proseBlocks } from '@/fake/reader';
import { sourcesOf } from '@/fake/sources';
import { fakeWordDetail, wordsIn, type FakeWordRow } from '@/fake/words';
import { useReadingOptions } from '@/lib/reading-options';
import { useShortcut } from '@/lib/use-shortcut';
import { useWidth } from '@/lib/use-width';

import { PatternPopover } from './-components/pattern-popover';
import { UnknownWordsColumn } from './-components/unknown-words-column';

// px, as the measure gives it: the content of a 2560 px window and wider.
const ultrawideWidth = 2200;

export const Route = createFileRoute('/projects/$projectId_/sources/$sourceId/reader')({
    component: ReaderTab
});

const sourceRoute = getRouteApi('/projects/$projectId_/sources/$sourceId');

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

// shortcut: a token that no fixture word covers, such as a particle, opens as a Known expression,
// until the reader reads each token's word from main.
function plainRow(id: string, text: string): FakeWordRow {
    return {
        id,
        spelling: text,
        kind: 'word',
        wordLists: [],
        known: true,
        canPlay: true,
        partOfSpeech: 'expression',
        name: false,
        likelyName: false
    };
}

/** The text of the Source with its marks, the Word detail beside it and the pattern popover. */
function ReaderTab() {
    const { t } = useTranslation();
    const { project, source } = sourceRoute.useLoaderData();
    const [options, setOptions] = useReadingOptions();
    // shortcut: the reader's state and Known edits live here, until the reader reads and writes main.
    const [focused, setFocused] = useState<number | null>(null);
    const [openWord, setOpenWord] = useState<string>();
    const [openPattern, setOpenPattern] = useState<string>();
    const [playing, setPlaying] = useState<string | null>(null);
    const [knownOverrides, setKnownOverrides] = useState<ReadonlyMap<string, boolean>>(new Map());
    const [knownPatterns, setKnownPatterns] = useState<ReadonlySet<string>>(new Set());

    // Every word of the Project, so a word the fixtures spread to other Sources still opens with
    // its own marks.
    const rows = useMemo(() => {
        const ids = sourcesOf(project.id).map(item => item.id);

        return wordsIn(ids, ids);
    }, [project.id]);
    const root = useRef<HTMLDivElement>(null);
    const width = useWidth(root);
    // An ultrawide window has room for the unknown words beside the text, with the detail docked.
    const ultrawide = width !== undefined && width >= ultrawideWidth;
    const unknownRows = useMemo(
        () =>
            wordsIn([source.id], [source.id])
                .map(row => ({ ...row, known: knownOverrides.get(row.id) ?? row.known }))
                .filter(row => !row.known)
                .toSorted((a, b) => (b.occurrences ?? 0) - (a.occurrences ?? 0)),
        [source.id, knownOverrides]
    );
    const fixture = source.layout === 'prose' ? proseBlocks : lineBlocks;
    // Known switches in the Word detail change the marks in the text at once.
    const blocks: ReaderBlock[] = useMemo(
        () =>
            fixture.map(block => ({
                ...block,
                sentences: block.sentences.map(sentence => ({
                    ...sentence,
                    tokens: sentence.tokens.map(token => {
                        const known =
                            token.wordId === null ? undefined : knownOverrides.get(token.wordId);

                        return known === undefined ? token : { ...token, unknown: !known };
                    })
                }))
            })),
        [fixture, knownOverrides]
    );
    const tokens = blocks.flatMap(block => block.sentences.flatMap(sentence => sentence.tokens));
    const openText = tokens.find(token => token.wordId === openWord)?.text ?? '';
    const openRow =
        openWord === undefined
            ? undefined
            : (rows.find(row => row.id === openWord) ?? plainRow(openWord, openText));
    const known = openRow === undefined ? false : (knownOverrides.get(openRow.id) ?? openRow.known);
    const pattern = openPattern === undefined ? undefined : fakePattern(openPattern);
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
        'j': () => {
            setOptions({ jlptColors: !options.jlptColors });
        },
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
                    className="max-w-[34em]"
                    layout={source.layout}
                    blocks={blocks}
                    fontSize={1.375 * options.textSize}
                    font={options.font}
                    lineSpacing={options.lineSpacing}
                    highlightUnknown={options.highlightUnknown}
                    colorByJlpt={options.jlptColors}
                    // Lines always show their numbers, as the canvas draws them; prose follows the option.
                    lineNumbers={source.layout === 'lines' || options.lineNumbers}
                    colors={colors}
                    focusedToken={focused}
                    playingId={playing}
                    popover={
                        pattern === undefined
                            ? null
                            : {
                                  kind: 'pattern',
                                  label: t('reader.pattern.kind'),
                                  content: (
                                      <PatternPopover
                                          pattern={pattern}
                                          inSource={patternCount(
                                              pattern,
                                              1 / Math.max(1, sourcesOf(project.id).length)
                                          )}
                                          projectId={project.id}
                                          known={knownPatterns.has(pattern.id) || pattern.known}
                                          onKnownChange={value => {
                                              setKnownPatterns(current => {
                                                  const next = new Set(current);

                                                  if (value) {
                                                      next.add(pattern.id);
                                                  } else {
                                                      next.delete(pattern.id);
                                                  }

                                                  return next;
                                              });
                                          }}
                                      />
                                  )
                              }
                    }
                    onFocusToken={setFocused}
                    onOpenWord={(wordId, position) => {
                        setFocused(position);
                        setOpenPattern(undefined);
                        setOpenWord(wordId);
                    }}
                    onOpenPattern={(patternId, position) => {
                        setFocused(position);
                        setOpenPattern(patternId);
                    }}
                    onClosePopover={() => {
                        setOpenPattern(undefined);
                    }}
                    // shortcut: no audio; the Sentence only shows as playing, until the Audio feature plays it.
                    onPlay={id => {
                        setPlaying(current => (current === id ? null : id));
                    }}
                />
            </div>
            {ultrawide ? (
                <UnknownWordsColumn
                    rows={unknownRows}
                    openId={openWord}
                    onOpen={id => {
                        setOpenPattern(undefined);
                        setOpenWord(id);
                    }}
                    onKnownChange={(id, value) => {
                        setKnownOverrides(current => new Map(current).set(id, value));
                    }}
                />
            ) : null}
            <SidePanel
                mode={ultrawide ? 'docked' : 'over'}
                open={openRow !== undefined}
                onClose={() => {
                    setOpenWord(undefined);
                }}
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
                {openRow === undefined ? null : (
                    <WordDetail
                        {...fakeWordDetail(openRow)}
                        known={known}
                        cardQueue="none"
                        onKnownChange={value => {
                            setKnownOverrides(current => new Map(current).set(openRow.id, value));
                        }}
                        onPlay={() => undefined}
                    />
                )}
            </SidePanel>
        </div>
    );
}
