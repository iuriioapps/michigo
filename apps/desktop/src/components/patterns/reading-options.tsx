import { Type } from 'lucide-react';
import {
    type ComponentProps,
    type ReactElement,
    type ReactNode,
    useEffect,
    useId,
    useRef,
    useState
} from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { NumberStepper } from '@/components/ui/number-stepper';
import * as Popover from '@/components/ui/popover';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { SwatchPicker } from '@/components/ui/swatch-picker';

export type ReaderFont = 'mincho' | 'gothic';
export type LineSpacing = 'tight' | 'normal' | 'loose';

/**
 * The fixed reader color pairs (#116), the same in both app themes. `scheme` says which set of
 * reader marks reads on the paper. `nameKey` is the accessible name where the label is shortened.
 */
export const readerColorPresets = [
    {
        id: 'sepia',
        labelKey: 'patterns.readingOptions.sepia',
        background: '#f4ecd8',
        text: '#5b4636',
        scheme: 'light'
    },
    {
        id: 'cream',
        labelKey: 'patterns.readingOptions.cream',
        background: '#f6f3e9',
        text: '#39322b',
        scheme: 'light'
    },
    {
        id: 'dark',
        labelKey: 'patterns.readingOptions.dark',
        background: '#202124',
        text: '#e3e3e3',
        scheme: 'dark'
    },
    {
        id: 'contrast',
        labelKey: 'patterns.readingOptions.contrast',
        nameKey: 'patterns.readingOptions.highContrast',
        background: '#000000',
        text: '#ffffff',
        scheme: 'dark'
    }
] as const;

export type ReaderColors = 'theme' | (typeof readerColorPresets)[number]['id'] | 'custom';

export interface ReadingOptionsValues {
    /** 1 is 100%. */
    textSize: number;
    font: ReaderFont;
    lineSpacing: LineSpacing;
    colors: ReaderColors;
    /** CSS hex colors, used while `colors` is `custom`. */
    customText: string;
    customBackground: string;
    highlightUnknown: boolean;
    jlptColors: boolean;
    lineNumbers: boolean;
}

/** The limits the stepper and the ⌘ + and ⌘ − keys share. */
export const textSizeRange = { min: 0.8, max: 2, step: 0.1 } as const;

/** The reader keys that toggle a display option, shown beside it. */
export const readingOptionsKeys = {
    highlightUnknown: 'U',
    jlptColors: 'J',
    lineNumbers: 'N'
} as const;

// Theme follows the app, so its swatch shows both themes and has no fixed pair.
const themeSwatch = 'linear-gradient(135deg, #ffffff 50%, #1c1b22 50%)';
const hexColor = /^#[\da-f]{6}$/i;

const jlptLevels = [
    { level: 5, line: 'bg-jl5' },
    { level: 4, line: 'bg-jl4' },
    { level: 3, line: 'bg-jl3' },
    { level: 2, line: 'bg-jl2' },
    { level: 1, line: 'bg-jl1' }
] as const;

const row = 'flex min-h-8 items-center gap-2.5 text-[14px] text-heading';
const section = 'text-[13px] font-medium text-heading';
const legend = 'flex flex-wrap gap-x-3 gap-y-1.5 pl-0.5 text-[12px] text-muted';
const legendItem = 'inline-flex items-center gap-1.5';
const colorInput =
    'h-7 w-8 shrink-0 cursor-pointer rounded-sm border border-strong bg-transparent p-0 ' +
    '[&::-webkit-color-swatch]:rounded-[3px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0';

export interface ReadingOptionsPanelProps {
    values: ReadingOptionsValues;
    defaults: ReadingOptionsValues;
    /** Color by JLPT level is offered only while a JLPT list is active. */
    jlptListActive: boolean;
    /** Reports one changed value. */
    onChange: (change: Partial<ReadingOptionsValues>) => void;
    onReset: () => void;
}

/** The options on their own, for a popover or inline. */
export function ReadingOptionsPanel({
    values,
    defaults,
    jlptListActive,
    onChange,
    onReset
}: ReadingOptionsPanelProps) {
    const { t } = useTranslation();
    const colorsId = useId();
    const defaultValues = new Map(Object.entries(defaults));
    const atDefaults = Object.entries(values).every(
        ([key, value]) => defaultValues.get(key) === value
    );

    return (
        <div className="flex flex-col gap-3">
            <span className={section}>{t('patterns.readingOptions.text')}</span>
            <div className={row}>
                <span className="grow">{t('patterns.readingOptions.textSize')}</span>
                <NumberStepper
                    label={t('patterns.readingOptions.textSize')}
                    decreaseLabel={t('patterns.readingOptions.smaller')}
                    increaseLabel={t('patterns.readingOptions.larger')}
                    {...textSizeRange}
                    format={{ style: 'percent' }}
                    value={values.textSize}
                    onValueChange={value => {
                        if (value !== null) {
                            onChange({ textSize: value });
                        }
                    }}
                />
            </div>
            <div className={row}>
                <span className="grow">{t('patterns.readingOptions.font')}</span>
                <SegmentedControl
                    aria-label={t('patterns.readingOptions.font')}
                    options={[
                        { value: 'mincho', label: t('patterns.readingOptions.mincho') },
                        { value: 'gothic', label: t('patterns.readingOptions.gothic') }
                    ]}
                    value={values.font}
                    onChange={font => onChange({ font })}
                />
            </div>
            <div className={row}>
                <span className="grow">{t('patterns.readingOptions.lineSpacing')}</span>
                <SegmentedControl
                    aria-label={t('patterns.readingOptions.lineSpacing')}
                    options={[
                        { value: 'tight', label: t('patterns.readingOptions.tight') },
                        { value: 'normal', label: t('patterns.readingOptions.normal') },
                        { value: 'loose', label: t('patterns.readingOptions.loose') }
                    ]}
                    value={values.lineSpacing}
                    onChange={lineSpacing => onChange({ lineSpacing })}
                />
            </div>
            <div className="flex flex-col gap-2">
                <span id={colorsId} className="text-[14px] text-heading">
                    {t('patterns.readingOptions.colors')}
                </span>
                <SwatchPicker
                    aria-labelledby={colorsId}
                    className="justify-between gap-x-2"
                    options={[
                        {
                            value: 'theme',
                            label: t('patterns.readingOptions.theme'),
                            background: themeSwatch
                        },
                        ...readerColorPresets.map(preset => ({
                            value: preset.id,
                            label: t(preset.labelKey),
                            name: 'nameKey' in preset ? t(preset.nameKey) : undefined,
                            background: preset.background,
                            color: preset.text
                        }))
                    ]}
                    customLabel={t('patterns.readingOptions.custom')}
                    value={values.colors}
                    onValueChange={(colors: ReaderColors) => onChange({ colors })}
                />
            </div>
            {values.colors === 'custom' ? (
                <>
                    <ColorField
                        label={t('patterns.readingOptions.customText')}
                        hexName={t('patterns.readingOptions.customTextHex')}
                        pickName={t('patterns.readingOptions.customTextPick')}
                        value={values.customText}
                        onChange={customText => onChange({ customText })}
                    />
                    <ColorField
                        label={t('patterns.readingOptions.customBackground')}
                        hexName={t('patterns.readingOptions.customBackgroundHex')}
                        pickName={t('patterns.readingOptions.customBackgroundPick')}
                        value={values.customBackground}
                        onChange={customBackground => onChange({ customBackground })}
                    />
                </>
            ) : null}
            <Separator />
            <span className={section}>{t('patterns.readingOptions.display')}</span>
            <SwitchRow
                label={t('patterns.readingOptions.highlightUnknown')}
                shortcut={readingOptionsKeys.highlightUnknown}
                checked={values.highlightUnknown}
                onChange={highlightUnknown => onChange({ highlightUnknown })}
            />
            {jlptListActive ? (
                <SwitchRow
                    label={t('patterns.readingOptions.jlptColors')}
                    shortcut={readingOptionsKeys.jlptColors}
                    checked={values.jlptColors}
                    onChange={jlptColors => onChange({ jlptColors })}
                />
            ) : null}
            {jlptListActive && values.jlptColors ? (
                <ul aria-label={t('patterns.readingOptions.jlptLegend')} className={legend}>
                    {jlptLevels.map(({ level, line }) => (
                        <li key={level} className={legendItem}>
                            <i className={`h-0.5 w-4 ${line}`} />
                            {t('patterns.readingOptions.level', { level })}
                        </li>
                    ))}
                    <li className={legendItem}>
                        <i className="h-0.5 w-4 bg-ul-neutral" />
                        {t('patterns.readingOptions.noLevel')}
                    </li>
                </ul>
            ) : null}
            <ul aria-label={t('patterns.readingOptions.marksLegend')} className={legend}>
                <li className={legendItem}>
                    <i className="h-3 w-4 rounded-[2px] bg-mark" />
                    {t('patterns.readingOptions.unknown')}
                </li>
                <li className={legendItem}>
                    <i className="w-4 border-t-2 border-dashed border-current" />
                    {t('patterns.readingOptions.unrecognized')}
                </li>
                <li className={legendItem}>
                    <i className="h-[5px] w-4 border-y-[1.5px] border-warning-line" />
                    {t('patterns.readingOptions.grammar')}
                </li>
                <li className={legendItem}>
                    <b
                        aria-hidden
                        lang="ja"
                        className="w-4 text-center font-read text-[13px]/none font-normal"
                    >
                        あ
                    </b>
                    {t('patterns.readingOptions.stopword')}
                </li>
            </ul>
            <SwitchRow
                label={t('patterns.readingOptions.lineNumbers')}
                shortcut={readingOptionsKeys.lineNumbers}
                checked={values.lineNumbers}
                onChange={lineNumbers => onChange({ lineNumbers })}
            />
            <Separator />
            <Button
                variant="ghost"
                size="sm"
                className="self-start"
                // Not `disabled`: a disabled button drops the focus to <body> right after a reset.
                aria-disabled={atDefaults}
                onClick={() => {
                    if (!atDefaults) {
                        onReset();
                    }
                }}
            >
                {t('patterns.readingOptions.reset')}
            </Button>
        </div>
    );
}

function SwitchRow({
    label,
    shortcut,
    checked,
    onChange
}: {
    label: ReactNode;
    shortcut: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}) {
    return (
        <label className={row}>
            <span className="grow">{label}</span>
            {/* The key is announced through aria-keyshortcuts, so the keycap stays out of the name. */}
            <Kbd aria-hidden className="mr-0.5">
                {shortcut}
            </Kbd>
            <Switch aria-keyshortcuts={shortcut} checked={checked} onCheckedChange={onChange} />
        </label>
    );
}

/**
 * A hex field beside the native picker. Both report on commit (the picker's `change`, the field's
 * blur or Enter), not on every input tick, so the reader repaints and saves once per color.
 */
function ColorField({
    label,
    hexName,
    pickName,
    value,
    onChange
}: {
    label: string;
    hexName: string;
    pickName: string;
    value: string;
    onChange: (value: string) => void;
}) {
    const [draft, setDraft] = useState(value);
    const [shown, setShown] = useState(value);
    if (shown !== value) {
        setShown(value);
        setDraft(value);
    }
    const valid = hexColor.test(draft);
    const picker = useRef<HTMLInputElement>(null);
    // React's onChange fires on every input tick; the native change fires once the pick is done.
    useEffect(() => {
        const input = picker.current!;
        input.value = value;
        const report = () => onChange(input.value);
        input.addEventListener('change', report);
        return () => input.removeEventListener('change', report);
    }, [value, onChange]);
    const commit = () => {
        if (valid && draft.toLowerCase() !== value.toLowerCase()) {
            onChange(draft.toLowerCase());
        }
    };

    return (
        <div className={row}>
            <span className="grow">{label}</span>
            <Input
                size="sm"
                tone="code"
                aria-label={hexName}
                aria-invalid={!valid}
                spellCheck={false}
                className="w-21 text-[12px]"
                value={draft}
                onValueChange={setDraft}
                onBlur={commit}
                onKeyDown={event => {
                    if (event.key === 'Enter') {
                        commit();
                    }
                }}
            />
            <input
                type="color"
                aria-label={pickName}
                className={colorInput}
                defaultValue={value}
                ref={picker}
            />
        </div>
    );
}

export interface ReadingOptionsProps
    extends
        ReadingOptionsPanelProps,
        Pick<ComponentProps<typeof Popover.Root>, 'open' | 'onOpenChange' | 'defaultOpen'> {
    /** The button that opens the popover. The page header's 32 px icon button by default. */
    trigger?: ReactElement;
}

/** Reading options in a popover, from the reader header or the Settings "Reader text" row. */
export function ReadingOptions({
    open,
    onOpenChange,
    defaultOpen,
    trigger,
    ...panel
}: ReadingOptionsProps) {
    const { t } = useTranslation();

    return (
        <Popover.Root open={open} onOpenChange={onOpenChange} defaultOpen={defaultOpen}>
            <Popover.Trigger
                render={
                    trigger ?? (
                        <Button icon={32} aria-label={t('patterns.readingOptions.title')}>
                            <Type aria-hidden />
                        </Button>
                    )
                }
            />
            {/* 352 px, not the kit's 320: measured at 320, the pills leave 81 px for "Line spacing", which needs 84. */}
            <Popover.Popup
                aria-label={t('patterns.readingOptions.title')}
                align="end"
                className="w-88"
            >
                <ReadingOptionsPanel {...panel} />
            </Popover.Popup>
        </Popover.Root>
    );
}
