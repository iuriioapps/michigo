import { useTranslation } from 'react-i18next';

import { Meta } from '@/components/ui/meta';
import { cn } from '@/lib/utils';

/** A reading in kana with its Pitch accent. */
export interface PitchReading {
    kana: string;
    /** The mora after which the pitch drops: 0 never drops. Left out when no Pitch dictionary has it. */
    accent?: number;
}

// A small kana belongs to the mora before it; っ and ー count as morae of their own.
const mora = /.[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]?/gu;

function patternOf(accent: number, length: number) {
    if (accent === 0) {
        return 'heiban';
    }
    if (accent === 1) {
        return 'atamadaka';
    }

    return accent >= length ? 'odaka' : 'nakadaka';
}

/** The kana with an overline over the high morae and a drop marker after the last one. */
export function PitchKana({ kana, accent, className }: PitchReading & { className?: string }) {
    const morae = kana.match(mora) ?? [];
    // Tokyo pitch: the first mora is low unless the drop follows it.
    const start = accent === 1 ? 0 : 1;
    const end = accent === 0 ? morae.length : (accent ?? 0);

    return (
        <span lang="ja" className={cn('text-base text-heading', className)}>
            {accent === undefined ? (
                kana
            ) : (
                <>
                    {morae.slice(0, start).join('')}
                    <span
                        className={cn(
                            'border-t-[1.5px] border-current pt-px',
                            accent > 0 && 'border-r-[1.5px] pr-px'
                        )}
                    >
                        {morae.slice(start, end).join('')}
                    </span>
                    {morae.slice(end).join('')}
                </>
            )}
        </span>
    );
}

/** Each reading with its pattern drawn and its accent number, whose title names the pattern. */
export function Readings({ readings }: { readings: readonly PitchReading[] }) {
    const { t } = useTranslation();

    return readings.map(reading => (
        <span key={`${reading.kana}${String(reading.accent)}`} className="inline-flex gap-2">
            <PitchKana {...reading} />
            {reading.accent === undefined ? null : (
                <Meta
                    title={t(
                        `patterns.wordDetail.pitch.${patternOf(reading.accent, reading.kana.match(mora)?.length ?? 0)}`
                    )}
                >
                    {reading.accent}
                </Meta>
            )}
        </span>
    ));
}
