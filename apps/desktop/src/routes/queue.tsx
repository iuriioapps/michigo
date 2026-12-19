import { Link, createFileRoute } from '@tanstack/react-router';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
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
import { queuedCards, type CardFormat, type QueuedCard } from '@/fake/queue';
import { textLang } from '@/lib/lang';

import { CardPreview } from './-components/card-preview';

export const Route = createFileRoute('/queue')({ component: QueuePage });

const formats: CardFormat[] = ['expression', 'reading'];

/**
 * The Card Queue: Queued cards to send to Anki as notes, with a preview of the open one.
 * shortcut: Send and Remove only change this page, until the Card Queue feature talks to Anki.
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
    const send = () => {
        // A sent card leaves the Card Queue; a card already in Anki is skipped and leaves too.
        const sent = count === 0 ? cards : cards.filter(card => selected.has(card.id));
        setCards(current => current.filter(card => !sent.includes(card)));
        setSelected(new Set());
        const skipped = sent.filter(card => card.status === 'inAnki').length;

        toasts.add({
            title: t(`queue.sent.${format}`, { count: sent.length - skipped }),
            description: skipped === 0 ? undefined : t('queue.skipped', { count: skipped }),
            type: 'success'
        });
    };

    return (
        <div className="flex h-full flex-col">
            <PageHeader
                title={t('queue.title')}
                description={t('queue.count', { count: cards.length })}
                actions={
                    cards.length === 0 ? undefined : (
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
                                onClick={send}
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
            {cards.length === 0 || open === undefined ? (
                <EmptyState
                    className="m-8"
                    heading={t('queue.empty.heading')}
                    headingLevel={2}
                    description={t('queue.empty.description')}
                />
            ) : (
                <div className="flex min-h-0 flex-1">
                    <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-8 pb-8">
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
                                    <TableHeaderCell>{t('queue.source')}</TableHeaderCell>
                                    <TableHeaderCell>{t('queue.status')}</TableHeaderCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {cards.map(card => (
                                    <TableRow
                                        key={card.id}
                                        aria-selected={card.id === open.id}
                                        onClick={() => {
                                            setOpenId(card.id);
                                        }}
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
                                            <button
                                                type="button"
                                                lang="ja"
                                                aria-current={card.id === open.id || undefined}
                                                className="text-left text-[17px] whitespace-nowrap text-heading"
                                                onClick={event => {
                                                    event.stopPropagation();
                                                    setOpenId(card.id);
                                                }}
                                            >
                                                {card.spelling}
                                            </button>
                                        </TableCell>
                                        <TableCell lang="ja" className="whitespace-nowrap">
                                            {card.reading}
                                        </TableCell>
                                        <TableCell>{card.meaning}</TableCell>
                                        <TableCell
                                            lang={
                                                card.source === undefined
                                                    ? undefined
                                                    : textLang(card.source)
                                            }
                                            className="text-[13px]"
                                        >
                                            {card.source}
                                        </TableCell>
                                        <TableCell>
                                            <Status status={card.status} />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    <aside
                        aria-label={t('queue.preview')}
                        className="flex w-90 flex-none flex-col gap-3 overflow-y-auto border-l border-base bg-surface px-6 pb-8"
                    >
                        <div className="flex items-baseline justify-between gap-2">
                            <h2 className="text-[13px] font-medium">{t('queue.preview')}</h2>
                            <span className="text-[13px] text-muted">
                                {t(`queue.formats.${format}`)}
                            </span>
                        </div>
                        <CardPreview card={open} format={format} />
                        <Link to="/settings" className={linkClasses()}>
                            {t('queue.editFormats')}
                        </Link>
                    </aside>
                </div>
            )}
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
        <span className="text-[13px] text-muted">{t(`queue.statuses.${status}`)}</span>
    );
}
