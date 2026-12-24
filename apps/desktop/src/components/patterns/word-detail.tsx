import { ChevronDown, Play, Plus, Trash2 } from 'lucide-react';
import { type ComponentProps, type KeyboardEvent, type Ref, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { linkClasses } from '@/components/ui/link';
import * as Menu from '@/components/ui/menu';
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
    /** For an Unrecognized piece: the Dictionary that has no entry for it. */
    noEntryIn?: string;
    /**
     * The Known switch, the first control the learner needs. The side panel passes it to its
     * Dialog's `initialFocus`, since the Play button comes before it in the header.
     */
    knownRef?: Ref<HTMLElement>;
    onPlay?: () => void;
    onKnownChange?: (known: boolean) => void;
    onWordListChange?: (id: string, member: boolean) => void;
    onNewWordList?: () => void;
    onAddToCardQueue?: () => void;
    onRemoveFromCardQueue?: () => void;
    /** Leaves out every action but Known, for a word whose other data is not stored. */
    readOnly?: boolean;
    /** Reported on blur or Enter, not on every key. */
    onTranslationChange?: (text: string) => void;
    /** Reported on blur, not on every key. */
    onNoteChange?: (text: string) => void;
    /** A Compound's reading. */
    onReadingChange?: (kana: string) => void;
    onAddPartOfSpeech?: () => void;
    onRemovePartOfSpeech?: (partOfSpeech: string) => void;
    onResetPartsOfSpeech?: () => void;
    onAddToNames?: () => void;
    onPromote?: () => void;
    onAddToStopwords?: () => void;
    onMakeGlobalName?: () => void;
    onRemoveFromNames?: () => void;
    onRemoveFromStopwords?: () => void;
    onDelete?: () => void;
    onOpenAudioSettings?: () => void;
    onOpenReferenceSettings?: () => void;
    onExpandReading?: (entryId: string) => void;
    onMakeCompound?: (entryId: string) => void;
    onExamplesScopeChange?: (scope: ExamplesScope) => void;
    onOpenExample?: (id: string) => void;
    onShowAllExamples?: () => void;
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

type KindAction =
    | 'addToNames'
    | 'promote'
    | 'addToStopwords'
    | 'makeGlobalName'
    | 'removeFromNames'
    | 'removeFromStopwords';

const kindActions: Partial<Record<WordKind, readonly KindAction[]>> = {
    unrecognized: ['addToNames', 'promote', 'addToStopwords'],
    projectName: ['makeGlobalName', 'removeFromNames'],
    globalName: ['removeFromNames'],
    stopword: ['removeFromStopwords']
};

/**
 * A Personal Dictionary field that keeps the typed text as a draft and reports it once, on
 * commit, so a keystroke does not write. The draft follows a new value from the feature.
 */
function CommitField({
    label,
    value,
    multiline = false,
    onCommit
}: {
    label: string;
    value: string;
    /** A note takes Enter as a new line, so it commits on blur only. */
    multiline?: boolean;
    onCommit: (text: string) => void;
}) {
    const [draft, setDraft] = useState(value);
    const [shown, setShown] = useState(value);

    if (value !== shown) {
        setShown(value);
        setDraft(value);
    }

    const commit = () => {
        if (draft !== value) {
            onCommit(draft);
        }
    };
    const control = {
        lang: textLang(draft),
        value: draft,
        onValueChange: setDraft,
        onBlur: commit
    };

    return (
        <Field label={label}>
            {multiline ? (
                <Textarea rows={2} {...control} />
            ) : (
                <Input
                    {...control}
                    onKeyDown={(event: KeyboardEvent) => {
                        // Enter also confirms an IME conversion, which must not commit.
                        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                            commit();
                        }
                    }}
                />
            )}
        </Field>
    );
}

const deletes: Partial<Record<WordKind, 'deleteCompound' | 'deleteWord'>> = {
    compound: 'deleteCompound',
    promoted: 'deleteWord'
};

/** The content of the Word detail panel or card. */
export function WordDetail({
    readOnly = false,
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
    noEntryIn,
    knownRef,
    onPlay,
    onKnownChange,
    onWordListChange,
    onNewWordList,
    onAddToCardQueue,
    onRemoveFromCardQueue,
    onTranslationChange,
    onNoteChange,
    onReadingChange,
    onAddPartOfSpeech,
    onRemovePartOfSpeech,
    onResetPartsOfSpeech,
    onAddToNames,
    onPromote,
    onAddToStopwords,
    onMakeGlobalName,
    onRemoveFromNames,
    onRemoveFromStopwords,
    onDelete,
    onOpenAudioSettings,
    onOpenReferenceSettings,
    onExpandReading,
    onMakeCompound,
    onExamplesScopeChange,
    onOpenExample,
    onShowAllExamples,
    className,
    ...props
}: WordDetailProps) {
    const { t } = useTranslation();
    const kindLabel = kindLabels[kind];
    const hint =
        readOnly && kind === 'unrecognized' ? ('unrecognizedReadOnly' as const) : hints[kind];
    const remove = deletes[kind];
    const runs: Record<KindAction, (() => void) | undefined> = {
        addToNames: onAddToNames,
        promote: onPromote,
        addToStopwords: onAddToStopwords,
        makeGlobalName: onMakeGlobalName,
        removeFromNames: onRemoveFromNames,
        removeFromStopwords: onRemoveFromStopwords
    };
    // An Unrecognized piece shows one summary line per lookup instead of the sections.
    const unrecognized = kind === 'unrecognized';

    return (
        <div className={cn('flex flex-col gap-3', className)} {...props}>
            <div className="flex flex-wrap items-center gap-2">
                <h2
                    lang="ja"
                    className={cn(
                        'text-xl font-semibold whitespace-nowrap',
                        unrecognized &&
                            'underline decoration-(--color-fg-muted) decoration-dashed decoration-[1.5px] underline-offset-7',
                        kind === 'stopword' && 'text-muted'
                    )}
                >
                    {spelling}
                </h2>
                {inflection === undefined ? null : <Meta>{inflection}</Meta>}
                {kindLabel === undefined ? null : (
                    <Meta>{t(`patterns.wordDetail.kind.${kindLabel}`)}</Meta>
                )}
                {unrecognized ? (
                    <Chip tone="dashed">{t('patterns.wordDetail.kind.unrecognized')}</Chip>
                ) : null}
                {likelyName ? (
                    <Chip tone="brand">{t('patterns.wordDetail.likelyName')}</Chip>
                ) : null}
                {audio === undefined ? null : kind === 'compound' || kind === 'promoted' ? (
                    <Button
                        variant="ghost"
                        icon={28}
                        className="ml-auto"
                        aria-label={t('patterns.wordDetail.playWord')}
                        disabled={audio === 'off'}
                        onClick={onPlay}
                    >
                        <Play aria-hidden />
                    </Button>
                ) : (
                    <Button
                        size="sm"
                        className="ml-auto"
                        disabled={audio === 'off'}
                        onClick={onPlay}
                    >
                        <Play aria-hidden />
                        {t('patterns.wordDetail.play')}
                    </Button>
                )}
            </div>
            {audio === 'off' ? (
                <p className="flex flex-wrap items-center gap-x-2 text-sm">
                    {t('patterns.wordDetail.audioOff')}
                    <button
                        type="button"
                        className={cn(linkClasses({ size: 'sm' }), 'min-h-6')}
                        onClick={onOpenAudioSettings}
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
                <div className="flex flex-wrap items-center gap-2 empty:hidden">
                    {lemma === undefined ? null : (
                        <span lang="ja" className="text-base/6 font-semibold text-heading">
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
                        {/* The artboard draws Add as a dashed Chip; the button gives it a 24 px target. */}
                        <button
                            type="button"
                            className="inline-flex min-h-6 cursor-pointer items-center rounded-full"
                            onClick={onAddPartOfSpeech}
                        >
                            <Chip tone="dashed">
                                <Plus aria-hidden />
                                {t('patterns.wordDetail.addPartOfSpeech')}
                            </Chip>
                        </button>
                        {partsOfSpeechChanged ? (
                            <button
                                type="button"
                                className={cn(linkClasses({ size: 'sm' }), 'ml-auto min-h-6')}
                                onClick={onResetPartsOfSpeech}
                            >
                                {t('patterns.wordDetail.resetPartsOfSpeech')}
                            </button>
                        ) : null}
                    </div>
                </Section>
            )}
            {hint === undefined ? null : (
                <p className="text-sm text-muted">{t(`patterns.wordDetail.${hint}`)}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 empty:hidden">
                {known === undefined ? null : (
                    <label className="inline-flex items-center gap-2 text-sm">
                        <Switch
                            ref={knownRef}
                            checked={known}
                            onCheckedChange={k => onKnownChange?.(k)}
                        />
                        {t('patterns.wordDetail.known')}
                    </label>
                )}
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
                        onAdd={() => onAddToCardQueue?.()}
                        onRemove={() => onRemoveFromCardQueue?.()}
                    />
                )}
                {(readOnly ? [] : (kindActions[kind] ?? [])).map((action, index) => (
                    <Button
                        key={action}
                        size="sm"
                        variant={unrecognized && index === 0 ? 'primary' : 'default'}
                        onClick={runs[action]}
                    >
                        {t(`patterns.wordDetail.${action}`)}
                    </Button>
                ))}
                {kind === 'word' && known !== undefined && !readOnly ? (
                    <Menu.Root>
                        <Menu.Trigger render={<Button size="sm" />}>
                            {t('patterns.wordDetail.more')}
                            <ChevronDown aria-hidden />
                        </Menu.Trigger>
                        <Menu.Popup aria-label={t('patterns.wordDetail.more')}>
                            <Menu.Item onClick={onAddToNames}>
                                {t('patterns.wordDetail.addToNames')}
                            </Menu.Item>
                            <Menu.Item onClick={onAddToStopwords}>
                                {t('patterns.wordDetail.addToStopwords')}
                            </Menu.Item>
                        </Menu.Popup>
                    </Menu.Root>
                ) : null}
            </div>
            {translation === undefined && note === undefined ? null : (
                <>
                    <Separator />
                    <Section title={t('patterns.wordDetail.personalDictionary')}>
                        {translation === undefined ? null : (
                            <CommitField
                                label={t('patterns.wordDetail.translation')}
                                value={translation}
                                onCommit={text => onTranslationChange?.(text)}
                            />
                        )}
                        {note === undefined ? null : (
                            <CommitField
                                multiline
                                label={t('patterns.wordDetail.note')}
                                value={note}
                                onCommit={text => onNoteChange?.(text)}
                            />
                        )}
                    </Section>
                </>
            )}
            {unrecognized ? (
                noEntryIn === undefined && examples === undefined ? null : (
                    <>
                        <Separator />
                        {noEntryIn === undefined ? null : (
                            <p className="text-sm">
                                {t('patterns.wordDetail.noEntryIn', { dictionary: noEntryIn })}
                            </p>
                        )}
                        {examples === undefined ? null : (
                            <p className="text-sm">
                                {t('patterns.wordDetail.exactExamples', { count: exampleCount })}
                            </p>
                        )}
                    </>
                )
            ) : (
                <>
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
                                    <p className="text-sm text-muted">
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
                                        onClick={onOpenReferenceSettings}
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
                        actionLabel={t('patterns.wordDetail.expandReading')}
                        onAction={id => onExpandReading?.(id)}
                    />
                    <RelatedEntries
                        title={t('patterns.wordDetail.sameReading')}
                        entries={sameReading}
                    />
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
                                onShowAll={() => onShowAllExamples?.()}
                            />
                        </>
                    )}
                </>
            )}
            {remove === undefined || readOnly ? null : (
                <>
                    <Separator />
                    <Button variant="danger" size="sm" className="self-start" onClick={onDelete}>
                        <Trash2 aria-hidden />
                        {t(`patterns.wordDetail.${remove}`)}
                    </Button>
                </>
            )}
        </div>
    );
}
