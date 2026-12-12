import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Progress } from '@/components/ui/progress';
import type { ReferenceItem } from '@/fake/reference';

/** Where an item came from: the Manifest and its date, or a file and its revision. */
export function Origin({ item }: { item: ReferenceItem }) {
    const { t } = useTranslation();

    return (
        <span className="text-sm text-muted">
            {item.origin.kind === 'file'
                ? t('settings.reference.file', { revision: item.origin.revision })
                : item.origin.date === undefined
                  ? t('settings.reference.manifest')
                  : t('settings.reference.manifestDated', {
                        date: Temporal.Instant.fromEpochMilliseconds(item.origin.date)
                    })}
        </span>
    );
}

/** The state of an item: a chip for what needs attention, the download, or plain text. */
export function Status({ item }: { item: ReferenceItem }) {
    const { t } = useTranslation();
    // An installed item the learner switched off reads as off, and back.
    const status =
        item.status.kind === 'installed' || item.status.kind === 'off'
            ? { kind: item.on ? ('installed' as const) : ('off' as const) }
            : item.status;

    switch (status.kind) {
        case 'update': {
            return <Chip tone="warn">{t('settings.reference.status.update')}</Chip>;
        }
        case 'building': {
            return <Chip tone="brand">{t('settings.reference.status.building')}</Chip>;
        }
        case 'skipped': {
            return (
                <Chip tone="warn">
                    {t('settings.reference.status.skipped', { count: status.rows })}
                </Chip>
            );
        }
        case 'downloading': {
            const progress = t('settings.reference.status.downloading', {
                done: status.done,
                total: status.total
            });

            return (
                <span className="flex items-center gap-3">
                    <Progress
                        aria-label={t('settings.reference.downloadOf', { name: item.name })}
                        getAriaValueText={() => progress}
                        value={status.done}
                        max={status.total}
                        // Shrinks in a narrow table instead of pushing it past its box.
                        className="min-w-12 flex-1 max-w-40"
                    />
                    <span className="text-sm whitespace-nowrap text-muted">{progress}</span>
                </span>
            );
        }
        default: {
            return (
                <span className="text-sm text-muted">
                    {t(`settings.reference.status.${status.kind}`)}
                </span>
            );
        }
    }
}

/** Update, Refresh, Remove or Cancel, as the item's state allows. */
export function Actions({ item, onAction }: { item: ReferenceItem; onAction: () => void }) {
    const { t } = useTranslation();

    return (
        <span className="flex justify-end gap-2">
            {item.status.kind === 'update' ? (
                <Button
                    size="sm"
                    aria-label={t('settings.reference.updateOf', { name: item.name })}
                    onClick={onAction}
                >
                    {t('settings.reference.update')}
                </Button>
            ) : null}
            {item.builtIn === true ? (
                <Button
                    size="sm"
                    aria-label={t('settings.reference.refreshOf', { name: item.name })}
                    onClick={onAction}
                >
                    {t('settings.reference.refresh')}
                </Button>
            ) : null}
            {item.status.kind === 'building' ? null : (
                <Button
                    size="sm"
                    // The visible word starts the name; the item tells the rows apart.
                    aria-label={t(
                        item.status.kind === 'downloading'
                            ? 'settings.reference.cancelOf'
                            : 'settings.reference.removeOf',
                        { name: item.name }
                    )}
                    onClick={onAction}
                >
                    {item.status.kind === 'downloading'
                        ? t('settings.reference.cancel')
                        : t('settings.reference.remove')}
                </Button>
            )}
        </span>
    );
}
