import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ReaderBlock } from '@/components/patterns/reader-text';
import { WordDetail } from '@/components/patterns/word-detail';
import { fakePattern, patternCount } from '@/fake/grammar';
import { lineBlocks, proseBlocks } from '@/fake/reader';
import { sourcesOf } from '@/fake/sources';
import { fakeWordDetail, wordsIn, type FakeWordRow } from '@/fake/words';

import { PatternPopover } from './-components/pattern-popover';
import { ReaderView } from './-components/reader-view';
import { StoredReader } from './-components/stored-reader';
import { UnknownWordsColumn } from './-components/unknown-words-column';

export const Route = createFileRoute('/projects/$projectId_/sources/$sourceId/reader')({
    component: ReaderTab
});

const sourceRoute = getRouteApi('/projects/$projectId_/sources/$sourceId');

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

function ReaderTab() {
    const { stored, sample } = sourceRoute.useLoaderData();

    return stored === undefined ? (
        <SampleReader {...sample} />
    ) : (
        <StoredReader text={stored.text} />
    );
}

/** The text of a sample Source with its marks, the Word detail beside it and the pattern popover. */
function SampleReader({
    project,
    source
}: Pick<
    NonNullable<ReturnType<typeof sourceRoute.useLoaderData>['sample']>,
    'project' | 'source'
>) {
    const { t } = useTranslation();
    // shortcut: the reader's state and Known edits live here, until the reader reads and writes main.
    const [openWord, setOpenWord] = useState<string>();
    const [openPattern, setOpenPattern] = useState<string>();
    const [knownOverrides, setKnownOverrides] = useState<ReadonlyMap<string, boolean>>(new Map());
    const [knownPatterns, setKnownPatterns] = useState<ReadonlySet<string>>(new Set());

    // Every word of the Project, so a word the fixtures spread to other Sources still opens with
    // its own marks.
    const rows = useMemo(() => {
        const ids = sourcesOf(project.id).map(item => item.id);

        return wordsIn(ids, ids);
    }, [project.id]);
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
    return (
        <ReaderView
            layout={source.layout}
            blocks={blocks}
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
            onOpenWord={wordId => {
                setOpenPattern(undefined);
                setOpenWord(wordId);
            }}
            onOpenPattern={setOpenPattern}
            onClosePopover={() => {
                setOpenPattern(undefined);
            }}
            aside={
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
            }
            detail={
                openRow === undefined ? null : (
                    <WordDetail
                        {...fakeWordDetail(openRow)}
                        known={known}
                        cardQueue="none"
                        onKnownChange={value => {
                            setKnownOverrides(current => new Map(current).set(openRow.id, value));
                        }}
                        onPlay={() => undefined}
                    />
                )
            }
            onCloseDetail={() => {
                setOpenWord(undefined);
            }}
        />
    );
}
