import preview from '../../../.storybook/preview';
import { Button } from '../ui/button';
import { Field } from '../ui/field';
import { Input } from '../ui/input';
import { NumberStepper } from '../ui/number-stepper';
import { Radio, RadioGroup } from '../ui/radio';
import { SectionNav, sectionNavItemClasses } from '../ui/section-nav';
import { SegmentedControl } from '../ui/segmented-control';
import { Select } from '../ui/select';
import { Separator } from '../ui/separator';
import { Switch } from '../ui/switch';
import { SettingRow, SettingsGroup, SettingsLayout } from './settings-layout';

// The preview draws every story in light and dark, so each nav landmark appears twice.
const parameters = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } };

const meta = preview.meta({ component: SettingsLayout, parameters });

const sections = ['General', 'Reference data', 'Audio Sources', 'Anki', 'Backup', 'About'];

const themes = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
    { value: 'system', label: 'System' }
] as const;

// Plain anchors stand in for the router links the Settings route renders.
const nav = (
    <SectionNav aria-label="Settings">
        {sections.map((section, index) => (
            <a
                key={section}
                className={sectionNavItemClasses}
                href={`#${section}`}
                aria-current={index === 0 ? 'page' : undefined}
            >
                <span>{section}</span>
            </a>
        ))}
    </SectionNav>
);

const themeRow = (
    <SettingRow
        label="Theme"
        description="System follows the setting of the operating system."
        control={aria => <SegmentedControl {...aria} options={themes} value="system" />}
    />
);

const readerTextRow = (
    <SettingRow
        label="Reader text"
        description="Text size, font, line spacing, colors and marks. The reader changes the same options."
        control={aria => (
            <Button size="sm" aria-haspopup="dialog" aria-describedby={aria['aria-describedby']}>
                Reading options…
            </Button>
        )}
    />
);

export const General = meta.story({
    render: () => (
        <SettingsLayout nav={nav}>
            <SettingsGroup heading="Appearance">
                {themeRow}
                <Separator />
                {readerTextRow}
            </SettingsGroup>
            <SettingsGroup heading="Coverage">
                <SettingRow
                    label="Coverage target for all of Michigo"
                    description="A Project can set its own target. Every Source uses the target of its Project."
                    control={<Input size="sm" className="w-17.5 text-right" defaultValue="95%" />}
                />
                <SettingRow
                    label="Show JLPT levels in coverage details"
                    description="The coverage details list each JLPT level with its words and how many are Known."
                    control={<Switch checked />}
                />
            </SettingsGroup>
            <SettingsGroup heading="Data folder">
                <div className="flex items-center gap-2">
                    <span className="code flex-1">~/Library/Application Support/Michigo</span>
                    <Button size="sm">Show in Finder</Button>
                </div>
                <span className="text-[13px] text-muted">
                    Keep this folder out of sync apps. To keep a copy in the cloud, save Backups to
                    a synced folder.
                </span>
            </SettingsGroup>
        </SettingsLayout>
    )
});

export const ProjectSettings = meta.story({
    render: () => (
        <SettingsLayout>
            <SettingsGroup heading="Project">
                <Field label="Name" className="max-w-90">
                    <Input defaultValue="葬送のフリーレン" lang="ja" />
                </Field>
            </SettingsGroup>
            <SettingsGroup heading="Coverage">
                <SettingRow label="How Project Coverage is counted" fieldset>
                    <RadioGroup value="pooled">
                        <label className="inline-flex items-center gap-2 text-[13px]">
                            <Radio value="pooled" />
                            Pooled: all words of all Sources, counted as one text
                        </label>
                        <label className="inline-flex items-center gap-2 text-[13px]">
                            <Radio value="average" />
                            Average of the Sources
                        </label>
                    </RadioGroup>
                </SettingRow>
                <SettingRow
                    label="Coverage target"
                    description="Uses 95% from Settings, General, until you set one here."
                    control={
                        <div className="flex items-center gap-2">
                            <Input size="sm" className="w-17.5 text-right" defaultValue="90%" />
                            <Button variant="ghost" size="sm">
                                Use the global target
                            </Button>
                        </div>
                    }
                />
            </SettingsGroup>
        </SettingsLayout>
    )
});

export const SwitchRow = meta.story({
    render: () => (
        <SettingRow
            label="Check for updates on start"
            description="Michigo asks GitHub once at start. Nothing else is sent."
            control={<Switch checked />}
        />
    )
});

export const SegmentedRow = meta.story({
    render: () => (
        <SettingRow
            label="Maturity"
            description="Cards with an interval of this many days or more count as Known."
            control={aria => (
                <SegmentedControl
                    {...aria}
                    options={[
                        { value: '7', label: '7 days' },
                        { value: '21', label: '21 days' },
                        { value: '60', label: '60 days' }
                    ]}
                    value="21"
                />
            )}
        />
    )
});

export const SelectRow = meta.story({
    render: () => (
        <SettingRow
            label="Deck"
            description="New cards go to this deck."
            control={
                <Select
                    aria-label="Deck"
                    items={[
                        { value: 'mining', label: 'Japanese::Mining' },
                        { value: 'core', label: 'Core 2k' }
                    ]}
                    defaultValue="mining"
                />
            }
        />
    )
});

export const ButtonRow = meta.story({ render: () => readerTextRow });

export const StepperRow = meta.story({
    render: () => (
        <SettingRow
            label="Snapshots to keep"
            description="The oldest Snapshot goes when a new one is taken."
            control={<NumberStepper label="Snapshots to keep" value={7} min={1} />}
        />
    )
});

export const DisabledButtonRow = meta.story({
    render: () => (
        <SettingRow
            label="Back up now"
            description="Choose a target folder first."
            control={aria => (
                <Button size="sm" disabled aria-describedby={aria['aria-describedby']}>
                    Back up now
                </Button>
            )}
        />
    )
});

export const LabelOnly = meta.story({
    render: () => <SettingRow label="Show pitch accent" control={<Switch checked />} />
});

// The full width and the 16 px gap of Audio Sources and Anki, with an action beside a heading.
export const FullWidthWithAction = meta.story({
    render: () => (
        <SettingsLayout nav={nav} width="full" gap={16}>
            <SettingsGroup heading="Connection">
                <SettingRow
                    label="Use Anki"
                    description="When off, nothing can be added to the Card Queue. Cards already queued are kept."
                    control={<Switch checked />}
                />
            </SettingsGroup>
            <SettingsGroup heading="Update from Anki" action={<Button>Update from Anki</Button>}>
                <span className="text-[13px] text-muted">
                    Words with a mature card become Known. Pickers need a running Anki.
                </span>
            </SettingsGroup>
        </SettingsLayout>
    )
});
