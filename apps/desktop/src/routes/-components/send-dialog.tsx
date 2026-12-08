import { useEffect, useEffectEvent, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions, type DialogProps } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { noAudioIds } from '@/fake/anki-status';
import type { CardFormat, QueuedCard } from '@/fake/queue';
import { useDialogRound } from '@/lib/use-opening';

export interface SendResult {
    /** Cards that became notes or were already in Anki: both leave the Card Queue. */
    leaving: ReadonlySet<string>;
    /** Cards Anki refused: they stay, marked Failed. */
    failed: ReadonlySet<string>;
}

export interface SendDialogProps {
    open: boolean;
    onClose: () => void;
    cards: readonly QueuedCard[];
    format: CardFormat;
    /** Called once the run ends, stopped or not, with what changed. */
    onSent: (result: SendResult) => void;
    finalFocus?: DialogProps['finalFocus'];
}

// One card a tick: the fake run takes a few seconds.
const tick = 250;

/**
 * Send: a blocking run that first scans for cards already in Anki, then makes a note of each
 * card, and its result. Stop keeps what was sent.
 * shortcut: the run steps on a timer and the card the fixture marks Failed fails, until the
 * Card Queue feature sends notes through AnkiConnect.
 */
export function SendDialog(props: SendDialogProps) {
    const [round, onClosed] = useDialogRound(props.open);

    return <Send key={round} {...props} onClosed={onClosed} />;
}

function Send({
    open,
    onClose,
    onClosed,
    cards,
    format,
    onSent,
    finalFocus
}: SendDialogProps & { onClosed: () => void }) {
    const { t } = useTranslation();
    // The duplicate scan comes first: cards already in Anki are skipped.
    // The page keeps the cards it sends unchanged until the dialog closes.
    const toSend = cards.filter(card => card.status !== 'inAnki');
    const inAnki = cards.length - toSend.length;
    const [done, setDone] = useState(0);
    const [stopped, setStopped] = useState(false);
    // Closed, the dialog has nothing to send yet.
    // Finished stays finished while the dialog fades out on its result.
    const finished = stopped || done >= toSend.length;
    const sent = toSend.slice(0, done);
    const failed = sent.filter(card => card.status === 'failed');
    const noAudio = sent.filter(card => noAudioIds.has(card.id));
    const current = toSend[done];

    const running = open && !finished;

    useEffect(() => {
        const timer = running
            ? setInterval(() => {
                  setDone(count => count + 1);
              }, tick)
            : undefined;

        return () => {
            clearInterval(timer);
        };
    }, [running]);

    const report = useEffectEvent(() => {
        onSent({
            leaving: new Set([
                ...cards.filter(card => card.status === 'inAnki').map(card => card.id),
                ...sent.filter(card => card.status !== 'failed').map(card => card.id)
            ]),
            failed: new Set(failed.map(card => card.id))
        });
    });

    // Reports the result once, when the run ends.
    useEffect(() => {
        if (open && finished) {
            report();
        }
    }, [open, finished]);

    return (
        <Dialog
            open={open}
            onClose={finished ? onClose : () => setStopped(true)}
            onClosed={onClosed}
            finalFocus={finalFocus}
            // The run is blocking: Stop and Escape end it, a click beside it does not.
            dismissible={finished}
            title={
                finished
                    ? t('queue.send.resultTitle', {
                          created: sent.length - failed.length,
                          inAnki,
                          failed: failed.length
                      })
                    : t(`queue.send.title.${format}`, { count: cards.length })
            }
            width="md"
        >
            {finished ? (
                <>
                    <ul className="flex flex-col gap-2 text-[13px]">
                        {noAudio.length === 0 ? null : (
                            <li>
                                <Trans
                                    i18nKey="queue.send.noAudio"
                                    components={{
                                        words: (
                                            // A data list: the marks between words are drawn.
                                            <span
                                                lang="ja"
                                                className="[&>span+span]:before:content-['、']"
                                            >
                                                {noAudio.map(card => (
                                                    <span key={card.id}>{card.spelling}</span>
                                                ))}
                                            </span>
                                        )
                                    }}
                                />
                            </li>
                        )}
                        {failed.map(card => (
                            <li key={card.id} className="text-danger">
                                <Trans
                                    i18nKey="queue.send.failed"
                                    values={{ word: card.spelling }}
                                    components={{ word: <span lang="ja" /> }}
                                />
                            </li>
                        ))}
                        <li className="text-muted">{t('queue.send.leaves')}</li>
                    </ul>
                    <DialogActions>
                        <Button variant="primary" onClick={onClose}>
                            {t('queue.send.close')}
                        </Button>
                    </DialogActions>
                </>
            ) : (
                <>
                    <Progress
                        aria-label={t('queue.send.progress')}
                        getAriaValueText={() =>
                            t('queue.send.progressValue', { done, count: toSend.length })
                        }
                        value={done}
                        max={Math.max(1, toSend.length)}
                    />
                    <p className="text-[13px]">
                        {current === undefined ? null : (
                            <Trans
                                i18nKey={`queue.send.step.${done % 2 === 0 ? 'audio' : 'note'}`}
                                values={{
                                    current: done + 1,
                                    count: toSend.length,
                                    word: current.spelling
                                }}
                                components={{ word: <span lang="ja" /> }}
                            />
                        )}
                    </p>
                    <p className="text-[13px] text-muted">
                        {t('queue.send.scan', { count: inAnki })}
                    </p>
                    <DialogActions>
                        <Button onClick={() => setStopped(true)}>{t('queue.send.stop')}</Button>
                    </DialogActions>
                </>
            )}
        </Dialog>
    );
}
