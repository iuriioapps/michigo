import { Play, Plus, Trash2 } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { linkClasses } from '@/components/ui/link';
import { Meta } from '@/components/ui/meta';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { textLang } from '@/lib/lang';
import { cn } from '@/lib/utils';

import {
    CardQueue,
    type CardQueueState,
    type WordListMembership,
    WordLists
} from './word-detail/actions';
import {
    Examples,
    type Example,
    type ExamplesScope,
    type Headword,
    Headwords,
    type Kanji,
    KanjiCards,
    RelatedEntries,
    type RelatedEntry,
    Section
} from './word-detail/entries';
import { type PitchPattern, type PitchReading, Readings } from './word-detail/pitch';

export type {
    CardQueueState,
    Example,
    ExamplesScope,
    Headword,
    Kanji,
    PitchPattern,
    PitchReading,
    RelatedEntry,
    WordListMembership
};

export type WordKind =
    | 'word'
    | 'unrecognized'
    | 'compound'
    | 'promoted'
    | 'projectName'
    | 'globalName'
    | 'stopword';

/** The actions that carry no value; the feature runs each one. */
export type WordAction =
    | 'play'
    | 'addToCardQueue'
    | 'removeFromCardQueue'
    | 'addPartOfSpeech'
    | 'resetPartsOfSpeech'
    | 'addToNames'
    | 'promote'
    | 'addToStopwords'
    | 'makeGlobalName'
    | 'removeFromNames'
    | 'removeFromStopwords'
    | 'delete'
    | 'openAudioSettings'
    | 'openReferenceSettings'
    | 'showAllExamples';

/** Every section shows only when its prop is given, so a variant leaves out what it lacks. */
export interface WordDetailProps extends Omit<ComponentProps<'div'>, 'children'> {
    kind?: WordKind;
    /** The text as it appears in the Source. */
    spelling: string;
    /** The inflection name, from the catalog. */
    inflection?: string;
    /** For an Unrecognized piece that looks like a name. */
    likelyName?: boolean;
    /** Leave out for no Play button; `off` when every Audio Source is off. */
    audio?: 'on' | 'off';
    /** The dictionary form, with its readings and Pitch accent patterns. */
    lemma?: string;
    readings?: readonly PitchReading[];
    jlpt?: number;
    frequencyRank?: number;
    partsOfSpeech?: readonly string[];
    /** Whether the parts of speech differ from the tokenizer value. */
    partsOfSpeechChanged?: boolean;
    known?: boolean;
    wordLists?: readonly WordListMembership[];
    cardQueue?: CardQueueState;
    translation?: string;
    note?: string;
    /** An empty list shows "No Dictionary entry". */
    headwords?: readonly Headword[];
    dictionaryInstalled?: boolean;
    otherReadings?: readonly RelatedEntry[];
    sameReading?: readonly RelatedEntry[];
    longerEntries?: readonly RelatedEntry[];
    kanji?: readonly Kanji[];
    examples?: readonly Example[];
    examplesScope?: ExamplesScope;
    /** How many Sentences the examples scope holds. */
    exampleCount?: number;
    onAction?: (action: WordAction) => void;
    onKnownChange?: (known: boolean) => void;
    onWordListChange?: (id: string, member: boolean) => void;
    onNewWordList?: () => void;
    onTranslationChange?: (text: string) => void;
    onNoteChange?: (text: string) => void;
    /** A Compound's reading. */
    onReadingChange?: (kana: string) => void;
    onRemovePartOfSpeech?: (partOfSpeech: string) => void;
    onMakeCompound?: (entryId: string) => void;
    onExamplesScopeChange?: (scope: ExamplesScope) => void;
    onOpenExample?: (id: string) => void;
}

const kindLabels: Partial<
    Record<WordKind, 'compound' | 'promoted' | 'projectName' | 'globalName' | 'stopword'>
> = {
    compound: 'compound',
    promoted: 'promoted',
    projectName: 'projectName',
    globalName: 'globalName',
    stopword: 'stopword'
};

const hints: Partial<Record<WordKind, 'unrecognizedHint' | 'promotedHint' | 'stopwordHint'>> = {
    unrecognized: 'unrecognizedHint',
    promoted: 'promotedHint',
    stopword: 'stopwordHint'
};

type KindAction = Extract<
    WordAction,
    | 'addToNames'
    | 'promote'
    | 'addToStopwords'
    | 'makeGlobalName'
    | 'removeFromNames'
    | 'removeFromStopwords'
>;

const kindActions: Partial<Record<WordKind, readonly KindAction[]>> = {
    unrecognized: ['addToNames', 'promote', 'addToStopwords'],
    projectName: ['makeGlobalName', 'removeFromNames'],
    globalName: ['removeFromNames'],
    stopword: ['removeFromStopwords']
};

const deletes: Partial<Record<WordKind, 'deleteCompound' | 'deleteWord'>> = {
    compound: 'deleteCompound',
    promoted: 'deleteWord'
};

/** The content of the Word detail panel or card. The first control is Known, for the panel to focus. */
export function WordDetail({
    kind = 'word',
    spelling,
    inflection,
    likelyName = false,
    audio,
    lemma,
    readings,
    jlpt,
    frequencyRank,
    partsOfSpeech,
    partsOfSpeechChanged = false,
    known,
    wordLists,
    cardQueue,
    translation,
    note,
    headwords,
    dictionaryInstalled = true,
    otherReadings = [],
    sameReading = [],
    longerEntries = [],
    kanji = [],
    examples,
    examplesScope = 'project',
    exampleCount = 0,
    onAction,
    onKnownChange,
    onWordListChange,
    onNewWordList,
    onTranslationChange,
    onNoteChange,
    onReadingChange,
    onRemovePartOfSpeech,
    onMakeCompound,
    onExamplesScopeChange,
    onOpenExample,
    className,
    ...props
}: WordDetailProps) {
    const { t } = useTranslation();
    const act = (action: WordAction) => () => onAction?.(action);
    const kindLabel = kindLabels[kind];
    const hint = hints[kind];
    const remove = deletes[kind];

    return (
        <div className={cn('flex flex-col gap-3', className)} {...props}>
            <div className="flex flex-wrap items-center gap-2">
                <h2
                    lang="ja"
                    className={cn(
                        'text-[20px] font-semibold whitespace-nowrap',
                        kind === 'unrecognized' &&
                            'underline decoration-(--color-fg-muted) decoration-dashed decoration-[1.5px] underline-offset-[7px]',
                        kind === 'stopword' && 'text-muted'
                    )}
                >
                    {spelling}
                </h2>
                {inflection === undefined ? null : <Meta>{inflection}</Meta>}
                {kindLabel === undefined ? null : (
                    <Meta>{t(`patterns.wordDetail.kind.${kindLabel}`)}</Meta>
                )}
                {kind === 'unrecognized' ? (
                    <Chip tone="dashed">{t('patterns.wordDetail.kind.unrecognized')}</Chip>
                ) : null}
                {likelyName ? (
                    <Chip tone="brand">{t('patterns.wordDetail.likelyName')}</Chip>
                ) : null}
                <span className="ml-auto flex items-center gap-3">
                    {known === undefined ? null : (
                        <label className="inline-flex items-center gap-2 text-[13px]">
                            <Switch checked={known} onCheckedChange={k => onKnownChange?.(k)} />
                            {t('patterns.wordDetail.known')}
                        </label>
                    )}
                    {audio === undefined ? null : (
                        <Button size="sm" disabled={audio === 'off'} onClick={act('play')}>
                            <Play aria-hidden />
                            {t('patterns.wordDetail.play')}
                        </Button>
                    )}
                </span>
            </div>
            {audio === 'off' ? (
                <p className="flex flex-wrap items-center gap-x-2 text-[13px]">
                    {t('patterns.wordDetail.audioOff')}
                    <button
                        type="button"
                        className={cn(linkClasses({ size: 'sm' }), 'min-h-6')}
                        onClick={act('openAudioSettings')}
                    >
                        {t('patterns.wordDetail.openAudioSettings')}
                    </button>
                </p>
            ) : null}
            {kind === 'compound' ? (
                <Field label={t('patterns.wordDetail.reading')}>
                    <Input
                        lang="ja"
                        value={readings?.[0]?.kana ?? ''}
                        onValueChange={kana => onReadingChange?.(kana)}
                    />
                </Field>
            ) : (
                <div className="flex flex-wrap items-center gap-2">
                    {lemma === undefined ? null : (
                        <span lang="ja" className="text-base font-semibold text-heading">
                            {lemma}
                        </span>
                    )}
                    {readings === undefined ? null : <Readings readings={readings} />}
                    {jlpt === undefined ? null : (
                        <Meta>{t('patterns.wordDetail.jlpt', { level: jlpt })}</Meta>
                    )}
                    {frequencyRank === undefined ? null : (
                        <Meta>
                            {t('patterns.wordDetail.frequencyRank', { rank: frequencyRank })}
                        </Meta>
                    )}
                </div>
            )}
            {partsOfSpeech === undefined ? null : (
                <Section title={t('patterns.wordDetail.partOfSpeech')}>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {partsOfSpeech.map(name => (
                            <Chip
                                key={name}
                                tone="selected"
                                removeLabel={t('patterns.wordDetail.removePartOfSpeech', { name })}
                                onRemove={() => onRemovePartOfSpeech?.(name)}
                            >
                                {name}
                            </Chip>
                        ))}
                        <Button variant="ghost" size="sm" onClick={act('addPartOfSpeech')}>
                            <Plus aria-hidden />
                            {t('patterns.wordDetail.addPartOfSpeech')}
                        </Button>
                        {partsOfSpeechChanged ? (
                            <button
                                type="button"
                                className={cn(linkClasses({ size: 'sm' }), 'ml-auto min-h-6')}
                                onClick={act('resetPartsOfSpeech')}
                            >
                                {t('patterns.wordDetail.resetPartsOfSpeech')}
                            </button>
                        ) : null}
                    </div>
                </Section>
            )}
            {hint === undefined ? null : (
                <p className="text-[13px] text-muted">{t(`patterns.wordDetail.${hint}`)}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 empty:hidden">
                {wordLists === undefined ? null : (
                    <WordLists
                        lists={wordLists}
                        onChange={(id, member) => onWordListChange?.(id, member)}
                        onNew={() => onNewWordList?.()}
                    />
                )}
                {cardQueue === undefined ? null : (
                    <CardQueue
                        state={cardQueue}
                        onAdd={act('addToCardQueue')}
                        onRemove={act('removeFromCardQueue')}
                    />
                )}
                {(kindActions[kind] ?? []).map((action, index) => (
                    <Button
                        key={action}
                        size="sm"
                        variant={kind === 'unrecognized' && index === 0 ? 'primary' : 'default'}
                        onClick={act(action)}
                    >
                        {t(`patterns.wordDetail.${action}`)}
                    </Button>
                ))}
            </div>
            {translation === undefined && note === undefined ? null : (
                <>
                    <Separator />
                    <Section title={t('patterns.wordDetail.personalDictionary')}>
                        {translation === undefined ? null : (
                            <Field label={t('patterns.wordDetail.translation')}>
                                <Input
                                    lang={textLang(translation)}
                                    value={translation}
                                    onValueChange={text => onTranslationChange?.(text)}
                                />
                            </Field>
                        )}
                        {note === undefined ? null : (
                            <Field label={t('patterns.wordDetail.note')}>
                                <Textarea
                                    rows={2}
                                    lang={textLang(note)}
                                    value={note}
                                    onChange={event => onNoteChange?.(event.target.value)}
                                />
                            </Field>
                        )}
                    </Section>
                </>
            )}
            {headwords === undefined ? null : (
                <>
                    <Separator />
                    <Section title={t('patterns.wordDetail.headwords')}>
                        {headwords.length > 0 ? (
                            <Headwords
                                headwords={headwords}
                                onUseSense={text => onTranslationChange?.(text)}
                            />
                        ) : (
                            <p className="text-[13px] text-muted">
                                {t(
                                    dictionaryInstalled
                                        ? 'patterns.wordDetail.noEntry'
                                        : 'patterns.wordDetail.noDictionary'
                                )}
                            </p>
                        )}
                        {dictionaryInstalled ? null : (
                            <Button
                                size="sm"
                                className="self-start"
                                onClick={act('openReferenceSettings')}
                            >
                                {t('patterns.wordDetail.openReferenceSettings')}
                            </Button>
                        )}
                    </Section>
                </>
            )}
            <RelatedEntries
                title={t('patterns.wordDetail.otherReadings')}
                entries={otherReadings}
            />
            <RelatedEntries title={t('patterns.wordDetail.sameReading')} entries={sameReading} />
            <RelatedEntries
                title={t('patterns.wordDetail.longerEntries')}
                entries={longerEntries}
                actionLabel={t('patterns.wordDetail.makeCompound')}
                onAction={id => onMakeCompound?.(id)}
            />
            <KanjiCards kanji={kanji} word={lemma ?? spelling} />
            {examples === undefined ? null : (
                <>
                    <Separator />
                    <Examples
                        examples={examples}
                        scope={examplesScope}
                        total={exampleCount}
                        onScopeChange={scope => onExamplesScopeChange?.(scope)}
                        onOpen={id => onOpenExample?.(id)}
                        onShowAll={act('showAllExamples')}
                    />
                </>
            )}
            {remove === undefined ? null : (
                <>
                    <Separator />
                    <Button
                        variant="danger"
                        size="sm"
                        className="self-start"
                        onClick={act('delete')}
                    >
                        <Trash2 aria-hidden />
                        {t(`patterns.wordDetail.${remove}`)}
                    </Button>
                </>
            )}
        </div>
    );
}
