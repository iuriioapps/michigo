import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { readerColorPresets } from '@/components/patterns/reading-options';
import { ReaderText, type ReaderBlock } from '@/components/patterns/reader-text';
import { SidePanel } from '@/components/patterns/side-panel';
import { WordDetail } from '@/components/patterns/word-detail';
import { fakePattern } from '@/fake/grammar';
import { lineBlocks, proseBlocks } from '@/fake/reader';
import { sourcesOf } from '@/fake/sources';
import { fakeWordDetail, wordsIn, type FakeWordRow } from '@/fake/words';
import { useReadingOptions } from '@/lib/reading-options';

import { PatternPopover } from './-components/pattern-popover';

export const Route = createFileRoute('/projects/$projectId_/sources/$sourceId/reader')({
    component: ReaderTab
});

const sourceRoute = getRouteApi('/projects/$projectId_/sources/$sourceId');

const presets = new Map<string, { text: string; background: string }>(
    readerColorPresets.map(preset => [preset.id, preset])
);

// A token that no fixture word covers, such as a particle, opens as a Known word.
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
    const [options] = useReadingOptions();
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
            ? { text: options.customText, background: options.customBackground }
            : presets.get(options.colors);

    return (
        <div className="relative flex min-h-0 flex-1">
            <div
                // The text keeps its own 40 px gutter for the play buttons and line numbers.
                className="min-w-0 flex-1 overflow-y-auto py-8 pr-12 pl-2"
                style={colors === undefined ? undefined : { background: colors.background }}
            >
                <ReaderText
                    className="max-w-[34em]"
                    layout={source.layout}
                    blocks={blocks}
                    fontSize={Math.round(22 * options.textSize)}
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
                                          inSource={Math.ceil(pattern.occurrences / 3)}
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
            <SidePanel
                mode="over"
                open={openRow !== undefined}
                onClose={() => {
                    setOpenWord(undefined);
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
