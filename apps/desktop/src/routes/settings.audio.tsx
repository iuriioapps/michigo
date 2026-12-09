import { createFileRoute } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SettingRow, SettingsGroup } from '@/components/patterns/settings-layout';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { SortableList } from '@/components/ui/sortable-list';
import { useToastManager } from '@/components/ui/toast';
import { audioCacheUsedMb, audioSources, type AudioSource } from '@/fake/integrations';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/settings/audio')({ component: AudioSources });

const cacheLimits = ['100', '250', '500', '1000'];

/**
 * Audio Sources in the order Michigo asks them, and the sentence audio cache.
 * shortcut: order and switches change this page; Add custom URL and Clear only confirm, until
 * the Audio feature runs in main.
 */
function AudioSources() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [sources, setSources] = useState(audioSources);
    const [limit, setLimit] = useState('250');
    // What each source needs set up, and its terms, in the catalog's words.
    const setupText = (source: AudioSource) => {
        switch (source.id) {
            case 'local': {
                return source.setup?.url ?? t('settings.audio.sources.local.setup');
            }
            case 'os': {
                return t('settings.audio.sources.os.setup', { voice: source.setup?.voice ?? '' });
            }
            case 'polly': {
                return t('settings.audio.sources.polly.setup', {
                    region: source.setup?.region ?? '',
                    voice: source.setup?.voice ?? ''
                });
            }
            case 'azure': {
                return t('settings.audio.sources.azure.setup', {
                    count: source.setup?.voices ?? 0
                });
            }
            case 'google': {
                return t('settings.audio.sources.google.setup', {
                    count: source.setup?.voices ?? 0
                });
            }
            case 'recordedB': {
                return t('settings.audio.sources.recordedB.setup');
            }
            default: {
                return t('settings.audio.sources.recordedA.setup');
            }
        }
    };
    const termsText = (source: AudioSource) =>
        source.id === 'recordedB'
            ? t('settings.audio.sources.recordedB.terms', { count: source.setup?.words ?? 0 })
            : t(`settings.audio.sources.${source.id}.terms`);

    return (
        <>
            <SettingsGroup
                heading={t('settings.audio.heading')}
                action={
                    <Button
                        size="sm"
                        onClick={() => {
                            toasts.add({ title: t('settings.audio.customAdded') });
                        }}
                    >
                        <Plus />
                        {t('settings.audio.addCustom')}
                    </Button>
                }
            >
                <p className="text-sm text-muted">{t('settings.audio.intro')}</p>
                <SortableList
                    density="compact"
                    columns={[
                        t('settings.audio.source'),
                        t('settings.audio.setup'),
                        t('settings.audio.terms')
                    ]}
                    items={sources.map(source => ({
                        id: source.id,
                        label: source.name,
                        on: source.on,
                        cells: [
                            <span key="name" className="flex flex-col">
                                <span>{source.name}</span>
                                <span className="text-xs text-muted">
                                    {t(`settings.audio.kinds.${source.kind}`)}
                                </span>
                            </span>,
                            <span
                                key="setup"
                                // A URL breaks anywhere; words and voice names break only between words.
                                className={cn(
                                    'text-sm text-muted',
                                    source.kind === 'custom' && 'break-all'
                                )}
                            >
                                {setupText(source)}
                            </span>,
                            <span key="terms" className="text-sm text-muted">
                                {termsText(source)}
                            </span>
                        ]
                    }))}
                    onMove={(from, to) => {
                        setSources(current => {
                            const next = [...current];
                            const [item] = next.splice(from, 1);

                            if (item !== undefined) {
                                next.splice(to, 0, item);
                            }

                            return next;
                        });
                    }}
                    onToggle={(id, on) => {
                        setSources(current =>
                            current.map(source => (source.id === id ? { ...source, on } : source))
                        );
                    }}
                />
                <p className="text-sm text-muted">{t('settings.audio.order')}</p>
                {/* shortcut: a note, until the list can disable the row where the system has no voice. */}
                <p className="text-sm text-muted">{t('settings.audio.linux')}</p>
            </SettingsGroup>
            <SettingsGroup heading={t('settings.audio.cache')}>
                <SettingRow
                    label={t('settings.audio.limit')}
                    description={t('settings.audio.used', { value: audioCacheUsedMb })}
                    control={
                        <div className="flex items-center gap-2">
                            <Select
                                size="sm"
                                aria-label={t('settings.audio.limit')}
                                items={cacheLimits.map(value => ({
                                    value,
                                    label: t('settings.audio.megabytes', { value: Number(value) })
                                }))}
                                value={limit}
                                onValueChange={value => {
                                    if (value !== null) {
                                        setLimit(value);
                                    }
                                }}
                            />
                            <Button
                                size="sm"
                                onClick={() => {
                                    toasts.add({ title: t('settings.audio.cleared') });
                                }}
                            >
                                {t('settings.audio.clear')}
                            </Button>
                        </div>
                    }
                />
                <p className="text-sm text-muted">{t('settings.audio.cacheNote')}</p>
            </SettingsGroup>
        </>
    );
}
