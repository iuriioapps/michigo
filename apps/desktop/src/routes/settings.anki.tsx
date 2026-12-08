import { createFileRoute } from '@tanstack/react-router';
import { ChevronDown, Plus, RefreshCw, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { AnkiUpdateDialog } from '@/components/anki-update-dialog';
import { SettingRow, SettingsGroup } from '@/components/patterns/settings-layout';
import { Button } from '@/components/ui/button';
import { cardClasses } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import * as Menu from '@/components/ui/menu';
import { NumberStepper } from '@/components/ui/number-stepper';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeaderCell,
    TableRow
} from '@/components/ui/table';
import { useToastManager } from '@/components/ui/toast';
import {
    ankiAddress,
    ankiDecks,
    ankiNoteTypes,
    ankiRules,
    ankiTags,
    ankiVersion,
    cardTemplates,
    markers
} from '@/fake/integrations';

export const Route = createFileRoute('/settings/anki')({ component: Anki });

type CardFormat = keyof typeof cardTemplates;

interface FormatSetup {
    deck: string;
    noteType: string;
    fields: { field: string; template: string }[];
    examples: number;
}

const items = (values: readonly string[]) => values.map(value => ({ value, label: value }));

/**
 * Anki: the connection, the rules Update from Anki reads, and the two card formats.
 * shortcut: the values change this page only, and Retry and Insert marker only confirm, until
 * the Anki feature stores them and talks to AnkiConnect.
 */
function Anki() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [useAnki, setUseAnki] = useState(true);
    const [rules, setRules] = useState(ankiRules);
    const [matureDays, setMatureDays] = useState(21);
    const [updateOpen, setUpdateOpen] = useState(false);
    const [format, setFormat] = useState<CardFormat>('expression');
    // Each card format keeps its own deck, note type, templates and examples.
    const [setups, setSetups] = useState<Record<CardFormat, FormatSetup>>({
        expression: {
            deck: ankiDecks[1] ?? '',
            noteType: ankiNoteTypes[1] ?? '',
            fields: cardTemplates.expression,
            examples: 3
        },
        reading: {
            deck: ankiDecks[1] ?? '',
            noteType: ankiNoteTypes[1] ?? '',
            fields: cardTemplates.reading,
            examples: 1
        }
    });
    const setup = setups[format];
    const change = (patch: Partial<FormatSetup>) => {
        setSetups(current => ({ ...current, [format]: { ...current[format], ...patch } }));
    };
    const addRule = useRef<HTMLButtonElement>(null);
    const removeRule = (id: string) => {
        const index = rules.findIndex(rule => rule.id === id);
        const next = rules[index + 1] ?? rules[index - 1];

        // The row goes, so focus moves to the next row's button, or to Add rule after the last.
        flushSync(() => {
            setRules(current => current.filter(rule => rule.id !== id));
        });
        (next === undefined
            ? addRule.current
            : document.querySelector<HTMLElement>(`[data-rule="${next.id}"]`)
        )?.focus();
    };

    return (
        // The card format sits beside the connection and the rules on a wide window.
        <div className="grid items-start gap-x-10 gap-y-6 min-[1440px]:grid-cols-[minmax(0,1fr)_minmax(360px,460px)]">
            <div className="flex flex-col gap-3">
                <SettingsGroup heading={t('settings.anki.connection')}>
                    <SettingRow
                        label={t('settings.anki.use')}
                        description={t('settings.anki.useDescription')}
                        control={<Switch checked={useAnki} onCheckedChange={setUseAnki} />}
                    />
                    <div className="flex items-center gap-3 text-[13px] text-muted">
                        {t('settings.anki.connected', { version: ankiVersion })}
                        <Button
                            size="sm"
                            onClick={() => {
                                toasts.add({ title: t('settings.anki.retried') });
                            }}
                        >
                            {t('settings.anki.retry')}
                        </Button>
                    </div>
                    <Field label={t('settings.anki.address')}>
                        <Input defaultValue={ankiAddress} className="font-mono" />
                    </Field>
                    <Field label={t('settings.anki.tags')}>
                        <Input defaultValue={ankiTags} />
                    </Field>
                </SettingsGroup>
                <SettingsGroup
                    heading={t('settings.anki.update')}
                    action={
                        <Button
                            size="sm"
                            onClick={() => {
                                setUpdateOpen(true);
                            }}
                        >
                            <RefreshCw />
                            {t('settings.anki.update')}
                        </Button>
                    }
                >
                    <p className="text-[13px] text-muted">{t('settings.anki.updateNote')}</p>
                    <Table density="compact">
                        <TableHead>
                            <TableRow>
                                <TableHeaderCell>{t('settings.anki.noteType')}</TableHeaderCell>
                                <TableHeaderCell>{t('settings.anki.field')}</TableHeaderCell>
                                <TableHeaderCell>{t('settings.anki.deck')}</TableHeaderCell>
                                <TableHeaderCell>
                                    <span className="sr-only">{t('settings.anki.actions')}</span>
                                </TableHeaderCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {rules.map(rule => (
                                <TableRow key={rule.id}>
                                    <TableCell>{rule.noteType}</TableCell>
                                    <TableCell>{rule.field}</TableCell>
                                    <TableCell>
                                        {rule.deck ?? t('settings.anki.allDecks')}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button
                                            variant="ghost"
                                            icon={24}
                                            data-rule={rule.id}
                                            aria-label={t('settings.anki.removeRule', {
                                                noteType: rule.noteType,
                                                field: rule.field,
                                                deck: rule.deck ?? t('settings.anki.allDecks')
                                            })}
                                            onClick={() => {
                                                removeRule(rule.id);
                                            }}
                                        >
                                            <X aria-hidden />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <Button
                        ref={addRule}
                        size="sm"
                        className="self-start"
                        onClick={() => {
                            setUpdateOpen(true);
                        }}
                    >
                        <Plus />
                        {t('settings.anki.addRule')}
                    </Button>
                    <SettingRow
                        label={t('settings.anki.mature')}
                        control={
                            <span className="flex items-center gap-2 text-[13px]">
                                <NumberStepper
                                    label={t('settings.anki.mature')}
                                    min={1}
                                    max={365}
                                    value={matureDays}
                                    onValueChange={value => {
                                        if (value !== null) {
                                            setMatureDays(value);
                                        }
                                    }}
                                />
                                {t('settings.anki.days', { count: matureDays })}
                            </span>
                        }
                    />
                </SettingsGroup>
            </div>
            <div className={cardClasses()}>
                <SettingsGroup
                    heading={t('settings.anki.format')}
                    action={
                        <SegmentedControl<CardFormat>
                            aria-label={t('settings.anki.format')}
                            value={format}
                            onChange={setFormat}
                            options={(['expression', 'reading'] as const).map(value => ({
                                value,
                                label: t(`settings.anki.formats.${value}`)
                            }))}
                        />
                    }
                >
                    <div className="grid grid-cols-2 gap-3">
                        <Field label={t('settings.anki.deck')}>
                            <Select
                                aria-label={t('settings.anki.deck')}
                                items={items(ankiDecks)}
                                value={setup.deck}
                                onValueChange={value => {
                                    if (value !== null) {
                                        change({ deck: value });
                                    }
                                }}
                            />
                        </Field>
                        <Field label={t('settings.anki.noteTypeInAnki')}>
                            <Select
                                aria-label={t('settings.anki.noteTypeInAnki')}
                                items={items(ankiNoteTypes)}
                                value={setup.noteType}
                                onValueChange={value => {
                                    if (value !== null) {
                                        change({ noteType: value });
                                    }
                                }}
                            />
                        </Field>
                    </div>
                    <Table density="compact">
                        <TableHead>
                            <TableRow>
                                <TableHeaderCell>{t('settings.anki.field')}</TableHeaderCell>
                                <TableHeaderCell>{t('settings.anki.template')}</TableHeaderCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {setup.fields.map(({ field, template }) => (
                                <TableRow key={field}>
                                    <TableCell>{field}</TableCell>
                                    <TableCell>
                                        <Input
                                            size="sm"
                                            aria-label={t('settings.anki.templateOf', { field })}
                                            value={template}
                                            className="font-mono"
                                            onChange={event => {
                                                const value = event.target.value;

                                                change({
                                                    fields: setup.fields.map(item =>
                                                        item.field === field
                                                            ? { ...item, template: value }
                                                            : item
                                                    )
                                                });
                                            }}
                                        />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <div className="flex items-center justify-between gap-3">
                        <Menu.Root>
                            <Menu.Trigger render={<Button size="sm" />}>
                                {t('settings.anki.insertMarker')}
                                <ChevronDown aria-hidden />
                            </Menu.Trigger>
                            <Menu.Popup aria-label={t('settings.anki.insertMarker')}>
                                {markers.map(marker => (
                                    <Menu.Item
                                        key={marker}
                                        className="font-mono"
                                        onClick={() => {
                                            toasts.add({ title: t('settings.anki.inserted') });
                                        }}
                                    >
                                        {marker}
                                    </Menu.Item>
                                ))}
                            </Menu.Popup>
                        </Menu.Root>
                        <NumberStepper
                            label={t('settings.anki.examples')}
                            min={0}
                            max={10}
                            value={setup.examples}
                            onValueChange={value => {
                                if (value !== null) {
                                    change({ examples: value });
                                }
                            }}
                        />
                    </div>
                    <p className="text-[13px] text-muted">{t('settings.anki.formatNote')}</p>
                </SettingsGroup>
            </div>
            <AnkiUpdateDialog
                open={updateOpen}
                onClose={() => {
                    setUpdateOpen(false);
                }}
            />
        </div>
    );
}
