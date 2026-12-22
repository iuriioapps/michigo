import { useTranslation } from 'react-i18next';

export interface InstantTimeProps {
    /** An instant in epoch milliseconds, as it arrives from main. */
    value: number;
    format: 'date' | 'dateTime';
    /** Layout and type only, such as `font-mono`. */
    className?: string;
}

/**
 * An instant in the learner's language and time zone, with the exact value in
 * `dateTime` for tests and assistive tools.
 */
export function InstantTime({ value, format, className }: InstantTimeProps) {
    const { t } = useTranslation();
    const instant = Temporal.Instant.fromEpochMilliseconds(value);

    return (
        <time dateTime={instant.toString()} className={className}>
            {t(`format.${format}`, { date: instant })}
        </time>
    );
}
