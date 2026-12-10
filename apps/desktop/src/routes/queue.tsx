import { Link, createFileRoute } from '@tanstack/react-router';
import { Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/patterns/page-header';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { linkClasses } from '@/components/ui/link';
import * as Menu from '@/components/ui/menu';
import { SplitButton } from '@/components/ui/split-button';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeaderCell,
    TableRow
} from '@/components/ui/table';
import { useToastManager } from '@/components/ui/toast';
import { readyFormats, useAnkiStatus } from '@/fake/anki-status';
import { queuedCards, type CardFormat, type QueuedCard } from '@/fake/queue';
import { textLang } from '@/lib/lang';
import { useMediaQuery } from '@/lib/use-media-query';
import { useWidth } from '@/lib/use-width';

import { CardPreview } from './-components/card-preview';
import { SendDialog } from './-components/send-dialog';

// px, as the measure gives it: below this the six columns no longer fit. At the canvas's 1280 px
// window the table has 616 px and keeps the column; at 1100 px it has 436.
const sourceWidth = 600;

export const Route = createFileRoute('/queue')({ component: QueuePage });

const formats: CardFormat[] = ['expression', 'reading'];

/**
 * The Card Queue: Queued cards to send to Anki as notes, with a preview of the open one.
 * shortcut: Send and Remove only change this page, and Retry only confirms, until the Card Queue
 * feature talks to Anki.
 */
function QueuePage() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [cards, setCards] = useState(queuedCards);
    const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
    const [openId, setOpenId] = useState(queuedCards[0]?.id);
    const [format, setFormat] = useState<CardFormat>('expression');
    const open = cards.find(card => card.id === openId) ?? cards[0];
    const inAnki = cards.filter(card => card.status === 'inAnki').length;
    const count = selected.size;
    const allChecked = count > 0 && count === cards.length;
    const toggle = (id: string, on: boolean) => {
        setSelected(current => {
            const next = new Set(current);

            if (on) {
                next.add(id);
            } else {
                next.delete(id);
            }

            return next;
        });
    };
    const anki = useAnkiStatus();
    const wide = useMediaQuery('(min-width: 68.75rem)');
    const list = useRef<HTMLDivElement>(null);
    const listWidth = useWidth(list);
    // Beside the preview the table is narrow: it leaves out Priority Source before it would clip Status.
    const withSource = listWidth === undefined || listWidth >= sourceWidth;
    const formatReady = readyFormats.has(format);
    // Send needs a running Anki and a set-up format; the rest of the page works without them.
    const sendable = anki === 'connected' && formatReady;
    // The cards of the last Send, kept while the dialog fades out on its result.
    const [sending, setSending] = useState<readonly QueuedCard[]>([]);
    const [sendOpen, setSendOpen] = useState(false);
    // Focus goes back to Send, or to the empty Card Queue when every card left.
    const emptyQueue = useRef<HTMLDivElement>(null);
    const retry = () => {
        toasts.add({ title: t('queue.anki.retried') });
    };

    return (
        <div className="flex h-full flex-col">
            <PageHeader
                title={t('queue.title')}
                description={t('queue.count', { count: cards.length })}
                actions={
                    cards.length === 0 || anki === 'off' ? undefined : (
                        <>
                            {count === 0 ? null : (
                                <Button
                                    variant="danger"
                                    onClick={() => {
                                        setCards(current =>
                                            current.filter(card => !selected.has(card.id))
                                        );
                                        setSelected(new Set());
                                        toasts.add({ title: t('queue.removed', { count }) });
                                    }}
                                >
                                    <Trash2 />
                                    {t('queue.remove', { count })}
                                </Button>
                            )}
                            <SplitButton
                                variant="primary"
                                menuLabel={t('queue.format')}
                                // aria-disabled keeps the format menu open to change.
                                aria-disabled={!sendable || undefined}
                                aria-describedby={sendable ? undefined : 'queue-send-blocked'}
                                onClick={() => {
                                    if (sendable) {
                                        setSending(
                                            count === 0
                                                ? cards
                                                : cards.filter(card => selected.has(card.id))
                                        );
                                        setSendOpen(true);
                                    }
                                }}
                                menu={
                                    <Menu.Popup align="end" aria-label={t('queue.format')}>
                                        <Menu.RadioGroup
                                            value={format}
                                            onValueChange={(value: CardFormat) => {
                                                setFormat(value);
                                            }}
                                        >
                                            {formats.map(item => (
                                                <Menu.RadioItem key={item} value={item}>
                                                    {t(`queue.formats.${item}`)}
                                                </Menu.RadioItem>
                                            ))}
                                        </Menu.RadioGroup>
                                    </Menu.Popup>
                                }
                            >
                                {count === 0
                                    ? t('queue.sendAll', { count: cards.length })
                                    : t('queue.sendSelected', { count })}
                            </SplitButton>
                        </>
                    )
                }
            />
            {anki === 'off' ? (
                <EmptyState
                    className="m-8"
                    heading={t('queue.anki.offHeading')}
                    headingLevel={2}
                    description={t('queue.anki.off')}
                    action={
                        <Link to="/settings/anki" className={linkClasses()}>
                            {t('queue.anki.openSettings')}
                        </Link>
                    }
                />
            ) : cards.length === 0 || open === undefined ? (
                <EmptyState
                    ref={emptyQueue}
                    tabIndex={-1}
                    className="m-8"
                    heading={t('queue.empty.heading')}
                    headingLevel={2}
                    description={t('queue.empty.description')}
                />
            ) : (
                <div className="flex min-h-0 flex-1">
                    <div
                        ref={list}
                        className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-8 pb-8"
                    >
                        {anki === 'connected' ? null : (
                            <Banner
                                tone={anki === 'closed' ? 'warn' : 'error'}
                                action={
                                    <Button size="sm" onClick={retry}>
                                        {t('queue.anki.retry')}
                                    </Button>
                                }
                            >
                                <span id="queue-send-blocked">{t(`queue.anki.${anki}`)}</span>
                            </Banner>
                        )}
                        {anki !== 'connected' || formatReady ? null : (
                            <Banner
                                tone="warn"
                                action={
                                    <Link to="/settings/anki" className={linkClasses()}>
                                        {t('queue.anki.setUp')}
                                    </Link>
                                }
                            >
                                <span id="queue-send-blocked">
                                    {t(`queue.anki.notSetUp.${format}`)}
                                </span>
                            </Banner>
                        )}
                        {inAnki === 0 ? null : (
                            <Banner tone="info">{t('queue.inAnki', { count: inAnki })}</Banner>
                        )}
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableHeaderCell className="w-10">
                                        <Checkbox
                                            aria-label={t('queue.selectAll')}
                                            checked={allChecked}
                                            indeterminate={count > 0 && !allChecked}
                                            onCheckedChange={checked => {
                                                setSelected(
                                                    new Set(
                                                        checked ? cards.map(card => card.id) : []
                                                    )
                                                );
                                            }}
                                        />
                                    </TableHeaderCell>
                                    <TableHeaderCell>{t('queue.word')}</TableHeaderCell>
                                    <TableHeaderCell>{t('queue.reading')}</TableHeaderCell>
                                    <TableHeaderCell>{t('queue.meaning')}</TableHeaderCell>
                                    {withSource ? (
                                        <TableHeaderCell>{t('queue.source')}</TableHeaderCell>
                                    ) : null}
                                    <TableHeaderCell>{t('queue.status')}</TableHeaderCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {cards.map(card => (
                                    <TableRow
                                        key={card.id}
                                        aria-selected={wide && card.id === open.id}
                                        onClick={
                                            wide
                                                ? () => {
                                                      setOpenId(card.id);
                                                  }
                                                : undefined
                                        }
                                    >
                                        <TableCell>
                                            <Checkbox
                                                aria-label={t('queue.select', {
                                                    word: card.spelling
                                                })}
                                                checked={selected.has(card.id)}
                                                onCheckedChange={checked => {
                                                    toggle(card.id, checked);
                                                }}
                                                onClick={event => {
                                                    event.stopPropagation();
                                                }}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            {/* The row click is for the pointer; this button opens the preview for everyone. */}
                                            {wide ? (
                                                <button
                                                    type="button"
                                                    lang="ja"
                                                    aria-current={card.id === open.id || undefined}
                                                    className="text-left text-lg whitespace-nowrap text-heading"
                                                    onClick={event => {
                                                        event.stopPropagation();
                                                        setOpenId(card.id);
                                                    }}
                                                >
                                                    {card.spelling}
                                                </button>
                                            ) : (
                                                <span
                                                    lang="ja"
                                                    className="text-lg whitespace-nowrap text-heading"
                                                >
                                                    {card.spelling}
                                                </span>
                                            )}
                                        </TableCell>
                                        <TableCell lang="ja" className="whitespace-nowrap">
                                            {card.reading}
                                        </TableCell>
                                        <TableCell>{card.meaning}</TableCell>
                                        {withSource ? (
                                            <TableCell
                                                lang={
                                                    card.source === undefined
                                                        ? undefined
                                                        : textLang(card.source)
                                                }
                                                className="text-sm"
                                            >
                                                {card.source}
                                            </TableCell>
                                        ) : null}
                                        <TableCell>
                                            <Status status={card.status} />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    {/* A narrow window leaves the table the room; the preview needs a wide one. */}
                    {wide ? (
                        <aside
                            aria-label={t('queue.preview')}
                            className="flex w-90 flex-none flex-col gap-3 overflow-y-auto border-l border-base bg-surface px-6 pb-8"
                        >
                            <div className="flex items-baseline justify-between gap-2">
                                <h2 className="text-sm font-medium">{t('queue.preview')}</h2>
                                <span className="text-sm text-muted">
                                    {t(`queue.formats.${format}`)}
                                </span>
                            </div>
                            <CardPreview card={open} format={format} />
                            <Link to="/settings" className={linkClasses()}>
                                {t('queue.editFormats')}
                            </Link>
                        </aside>
                    ) : null}
                </div>
            )}
            <SendDialog
                open={sendOpen}
                onClose={() => {
                    setSendOpen(false);
                }}
                finalFocus={() => emptyQueue.current ?? true}
                cards={sending}
                format={format}
                onSent={({ leaving }) => {
                    // A created card and one already in Anki leave; a failed one stays, marked.
                    setCards(current => current.filter(card => !leaving.has(card.id)));
                    setSelected(new Set());
                }}
            />
        </div>
    );
}

function Status({ status }: { status: QueuedCard['status'] }) {
    const { t } = useTranslation();

    return status === 'inAnki' ? (
        <Chip tone="warn">{t('queue.statuses.inAnki')}</Chip>
    ) : status === 'failed' ? (
        <Chip tone="error">{t('queue.statuses.failed')}</Chip>
    ) : (
        <span className="text-sm text-muted">{t(`queue.statuses.${status}`)}</span>
    );
}
