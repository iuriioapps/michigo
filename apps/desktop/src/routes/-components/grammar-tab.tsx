import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { GrammarList } from '@/components/patterns/grammar-list';
import { useToastManager } from '@/components/ui/toast';
import { grammarPatterns } from '@/fake/grammar';

/**
 * The Grammar tab of a Project or a Source: the fixture patterns, counted for a share of the
 * Project's Sources.
 */
export function GrammarTab({ share, scope }: { share: number; scope?: ReactNode }) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    // shortcut: Known values live here, until the Grammar feature stores them in main.
    const [known, setKnown] = useState<ReadonlyMap<string, boolean>>(new Map());

    return (
        <div className="min-h-0 flex-1 overflow-y-auto px-8 pt-4 pb-8">
            <GrammarList
                className="max-w-240"
                scope={scope}
                patterns={grammarPatterns.map(pattern => ({
                    ...pattern,
                    // shortcut: a share of the Project's count stands in, until Grammar counts per Source.
                    count: Math.max(1, Math.round(pattern.occurrences * share)),
                    known: known.get(pattern.id) ?? pattern.known
                }))}
                onKnownChange={(id, value) => {
                    setKnown(current => new Map(current).set(id, value));
                }}
                onShowAll={() => {
                    toasts.add({ title: t('grammar.showAll') });
                }}
            />
        </div>
    );
}
