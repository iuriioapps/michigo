import { useTranslation } from 'react-i18next';

import { Meta } from '@/components/ui/meta';
import { cn } from '@/lib/utils';

import { Explained } from './explained';

/**
 * A Pitch accent pattern as `packages/pitch` computes it (#93): the morae already split and
 * marked high or low. The renderer only draws it.
 */
export interface PitchPattern {
    morae: readonly { text: string; high: boolean }[];
    /** The mora after which the pitch drops, counted from 1; 0 never drops. Shown as the number. */
    position: number;
    category: 'heiban' | 'atamadaka' | 'nakadaka' | 'odaka';
    /** The Pitch dictionaries the pattern comes from. */
    sources: readonly string[];
}

/** A reading in kana with its Pitch accent, left out when no Pitch dictionary has it. */
export interface PitchReading {
    kana: string;
    pitch?: PitchPattern;
}

/** The kana with an overline over the high morae and a drop marker after the drop mora. */
export function PitchKana({ kana, pitch, className }: PitchReading & { className?: string }) {
    return (
        <span lang="ja" className={cn('text-base/6 text-heading', className)}>
            {pitch === undefined
                ? kana
                : pitch.morae.map((mora, index) => (
                      <span
                          // oxlint-disable-next-line react/no-array-index-key -- the morae are a fixed sequence
                          key={index}
                          className={cn(
                              mora.high && 'border-t-[1.5px] border-current pt-px',
                              index + 1 === pitch.position && 'border-r-[1.5px] pr-px'
                          )}
                      >
                          {mora.text}
                      </span>
                  ))}
        </span>
    );
}

/** Each reading with its pattern drawn and its number, which explains the pattern and its sources. */
export function Readings({ readings }: { readings: readonly PitchReading[] }) {
    const { t } = useTranslation();

    return readings.map(({ kana, pitch }) => (
        <span key={`${kana}${String(pitch?.position)}`} className="inline-flex gap-2">
            <PitchKana kana={kana} pitch={pitch} />
            {pitch === undefined ? null : (
                <Explained
                    trigger={<Meta />}
                    explanation={t('patterns.wordDetail.pitch.explanation', {
                        pattern: t(`patterns.wordDetail.pitch.${pitch.category}`),
                        sources: pitch.sources
                    })}
                >
                    {pitch.position}
                </Explained>
            )}
        </span>
    ));
}
