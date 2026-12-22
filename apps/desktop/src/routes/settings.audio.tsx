import { createFileRoute } from '@tanstack/react-router';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SettingRow, SettingsGroup } from '@/components/patterns/settings-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SortableList } from '@/components/ui/sortable-list';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToastManager } from '@/components/ui/toast';
import {
    audioCacheUsedMb,
    audioSources,
    osVoices,
    pollyRegions,
    pollyVoices,
    type AudioSource
} from '@/fake/integrations';
import { useSystem } from '@/fake/system';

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
    const { systemVoice } = useSystem();
    // What each source needs set up, and its terms, in the catalog's words.
    const setupText = (source: AudioSource) => {
        switch (source.id) {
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
                        // A system without a voice keeps the System voice row off.
                        on: source.id === 'os' && !systemVoice ? false : source.on,
                        toggleDisabled: source.id === 'os' && !systemVoice,
                        cells: [
                            <span key="name" className="flex flex-col">
                                <span>{source.name}</span>
                                <span className="text-xs text-muted">
                                    {t(`settings.audio.kinds.${source.kind}`)}
                                </span>
                            </span>,
                            <SetupCell key="setup" source={source} text={setupText(source)} />,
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

/**
 * What an Audio Source needs set up: a URL template, a voice, a key and region, or a line of text.
 * shortcut: the values live in this row and Remove only confirms, until the Audio feature stores them.
 */
function SetupCell({ source, text }: { source: AudioSource; text: string }) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [osVoice, setOsVoice] = useState(source.setup?.voice ?? osVoices[0] ?? null);
    const [region, setRegion] = useState(source.setup?.region ?? pollyRegions[0] ?? null);
    const [pollyVoice, setPollyVoice] = useState(source.setup?.voice ?? null);
    const { systemVoice, keyring } = useSystem();
    const [keyringOpen, setKeyringOpen] = useState(false);

    switch (source.id) {
        case 'local': {
            return (
                <span className="flex items-center gap-1">
                    <Input
                        size="sm"
                        className="min-w-0 flex-1 font-mono"
                        aria-label={t('settings.audio.urlTemplate')}
                        defaultValue={source.setup?.url}
                    />
                    <Button
                        variant="ghost"
                        icon={28}
                        aria-label={t('settings.audio.remove', { name: source.name })}
                        onClick={() => {
                            toasts.add({
                                title: t('settings.audio.removed', { name: source.name })
                            });
                        }}
                    >
                        <X />
                    </Button>
                </span>
            );
        }
        case 'os': {
            if (!systemVoice) {
                return (
                    <span className="flex flex-col gap-0.5 text-sm">
                        <span className="text-heading">{t('settings.audio.unavailable')}</span>
                        <span className="text-muted">{t('settings.audio.noVoice')}</span>
                    </span>
                );
            }

            return (
                <Select<string | null>
                    size="sm"
                    aria-label={source.name}
                    items={osVoices.map(voice => ({
                        value: voice,
                        label: t('settings.audio.sources.os.setup', { voice })
                    }))}
                    value={osVoice}
                    onValueChange={setOsVoice}
                />
            );
        }
        case 'polly': {
            return (
                <span className="flex flex-wrap items-center gap-1.5">
                    <Input
                        size="sm"
                        className="w-30"
                        aria-label={t('settings.audio.accessKey')}
                        placeholder={t('settings.audio.accessKey')}
                    />
                    <Input
                        size="sm"
                        type="password"
                        className="w-28"
                        aria-label={t('settings.audio.secretKey')}
                        placeholder={t('settings.audio.secretKey')}
                        // Without a keyring, a key is stored only after a warning.
                        onBlur={event => {
                            if (!keyring && event.currentTarget.value !== '') {
                                setKeyringOpen(true);
                            }
                        }}
                    />
                    <ConfirmDialog
                        open={keyringOpen}
                        onClose={() => {
                            setKeyringOpen(false);
                        }}
                        title={t('system.keyring.title')}
                        confirmLabel={t('system.keyring.confirm')}
                        cancelLabel={t('system.keyring.cancel')}
                        onConfirm={() => {
                            setKeyringOpen(false);
                            toasts.add({ title: t('system.keyring.stored') });
                        }}
                    >
                        <p>{t('system.keyring.body')}</p>
                    </ConfirmDialog>
                    <Select<string | null>
                        size="sm"
                        aria-label={t('settings.audio.region')}
                        items={pollyRegions.map(item => ({ value: item, label: item }))}
                        value={region}
                        onValueChange={setRegion}
                    />
                    <Select<string | null>
                        size="sm"
                        aria-label={t('settings.audio.voice')}
                        items={pollyVoices.map(voice => ({
                            value: voice.name,
                            label: t(`settings.audio.sources.polly.voice_${voice.gender}`, {
                                voice: voice.name
                            })
                        }))}
                        value={pollyVoice}
                        onValueChange={setPollyVoice}
                    />
                </span>
            );
        }
        default: {
            return <span className="text-sm text-muted">{text}</span>;
        }
    }
}
