import { createFileRoute } from '@tanstack/react-router';
import { Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SettingsGroup } from '@/components/patterns/settings-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Radio, RadioGroup } from '@/components/ui/radio';
import { SortableList } from '@/components/ui/sortable-list';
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
    dictionaries,
    frequencyLists,
    jlptLists,
    manifestUrl,
    pitchDictionaries,
    type ReferenceItem
} from '@/fake/reference';

import { Actions, Origin, Status } from './-components/reference-rows';

export const Route = createFileRoute('/settings/reference')({ component: ReferenceData });

// The keys a radio group takes from any control inside it.
const radioKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']);

const move = (items: ReferenceItem[], from: number, to: number) => {
    const next = [...items];
    const [item] = next.splice(from, 1);

    if (item !== undefined) {
        next.splice(to, 0, item);
    }

    return next;
};

/**
 * Reference data: the Manifest, the Dictionaries and pitch dictionaries in their order, and the
 * one active JLPT and Frequency list.
 * shortcut: order, switches and the active lists change this page; every other action only
 * confirms, until Reference data runs in main.
 */
function ReferenceData() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [dicts, setDicts] = useState(dictionaries);
    const [pitch, setPitch] = useState(pitchDictionaries);
    const [jlpt, setJlpt] = useState(jlptLists.find(item => item.on)?.id);
    const [frequency, setFrequency] = useState(frequencyLists.find(item => item.on)?.id);
    const confirm = () => {
        toasts.add({ title: t('settings.reference.queued') });
    };
    const columns = [
        t('settings.reference.name'),
        t('settings.reference.origin'),
        t('settings.reference.state'),
        <span key="actions" className="sr-only">
            {t('settings.reference.actions')}
        </span>
    ];
    const sortable = (items: ReferenceItem[]) =>
        items.map(item => ({
            id: item.id,
            label: item.name,
            on: item.on,
            // A download or an index build cannot be dragged until it is installed.
            canMove: item.status.kind !== 'downloading' && item.status.kind !== 'building',
            cells: [
                item.name,
                <Origin key="origin" item={item} />,
                <Status key="status" item={item} />,
                <Actions key="actions" item={item} onAction={confirm} />
            ]
        }));
    const toggle = (setter: typeof setDicts) => (id: string, on: boolean) => {
        setter(current => current.map(item => (item.id === id ? { ...item, on } : item)));
    };
    const activeList = (
        label: string,
        items: ReferenceItem[],
        value: string | undefined,
        onChange: (id: string) => void
    ) => (
        <RadioGroup
            aria-label={label}
            value={value}
            onValueChange={next => {
                onChange(String(next));
            }}
        >
            <Table density="compact">
                <TableHead>
                    <TableRow>
                        <TableHeaderCell className="w-10">
                            {t('settings.reference.active')}
                        </TableHeaderCell>
                        {columns.map((column, index) => (
                            // oxlint-disable-next-line react/no-array-index-key -- fixed headers
                            <TableHeaderCell key={index}>{column}</TableHeaderCell>
                        ))}
                    </TableRow>
                </TableHead>
                <TableBody>
                    {items.map(item => (
                        <TableRow key={item.id}>
                            <TableCell>
                                <Radio value={item.id} aria-label={item.name} />
                            </TableCell>
                            <TableCell>{item.name}</TableCell>
                            <TableCell>
                                <Origin item={item} />
                            </TableCell>
                            <TableCell>
                                <Status item={item} />
                            </TableCell>
                            {/* Arrow keys here stay with the buttons; the radio group would take them. */}
                            <TableCell
                                onKeyDown={event => {
                                    if (radioKeys.has(event.key)) {
                                        event.stopPropagation();
                                    }
                                }}
                            >
                                <Actions item={item} onAction={confirm} />
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </RadioGroup>
    );

    return (
        <>
            <SettingsGroup
                heading={t('settings.reference.manifestHeading')}
                action={
                    <Button variant="primary" size="sm" onClick={confirm}>
                        <Upload />
                        {t('settings.reference.import')}
                    </Button>
                }
            >
                <div className="flex flex-wrap items-center gap-2">
                    <Input
                        readOnly
                        aria-label={t('settings.reference.manifestHeading')}
                        value={manifestUrl}
                        className="min-w-60 flex-1 font-mono text-[13px]"
                    />
                    <Button onClick={confirm}>{t('settings.reference.change')}</Button>
                    <Button onClick={confirm}>{t('settings.reference.reset')}</Button>
                    <span className="text-[13px] text-muted">
                        {t('settings.reference.checked')}
                    </span>
                </div>
            </SettingsGroup>
            <SettingsGroup heading={t('settings.reference.dictionaries')}>
                <p className="text-[13px] text-muted">{t('settings.reference.dictionariesNote')}</p>
                <SortableList
                    density="compact"
                    columns={columns}
                    items={sortable(dicts)}
                    onMove={(from, to) => {
                        setDicts(current => move(current, from, to));
                    }}
                    onToggle={toggle(setDicts)}
                />
            </SettingsGroup>
            <SettingsGroup heading={t('settings.reference.pitch')}>
                <p className="text-[13px] text-muted">{t('settings.reference.pitchNote')}</p>
                <SortableList
                    density="compact"
                    columns={columns}
                    items={sortable(pitch)}
                    onMove={(from, to) => {
                        setPitch(current => move(current, from, to));
                    }}
                    onToggle={toggle(setPitch)}
                />
            </SettingsGroup>
            <SettingsGroup heading={t('settings.reference.jlpt')}>
                <p className="text-[13px] text-muted">{t('settings.reference.jlptNote')}</p>
                {activeList(t('settings.reference.jlpt'), jlptLists, jlpt, setJlpt)}
            </SettingsGroup>
            <SettingsGroup heading={t('settings.reference.frequency')}>
                <p className="text-[13px] text-muted">{t('settings.reference.frequencyNote')}</p>
                {activeList(
                    t('settings.reference.frequency'),
                    frequencyLists,
                    frequency,
                    setFrequency
                )}
            </SettingsGroup>
        </>
    );
}
