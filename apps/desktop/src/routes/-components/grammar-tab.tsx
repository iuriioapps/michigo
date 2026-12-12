import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { GrammarList } from '@/components/patterns/grammar-list';
import { useToastManager } from '@/components/ui/toast';
import { grammarPatterns, patternCount } from '@/fake/grammar';

/**
 * The Grammar tab of a Project or a Source: the fixture patterns, counted for a share of the
 * Project's Sources.
 */
export function GrammarTab({ share, scope }: { share: number; scope?: ReactNode }) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    // A Source's own tab names no Source and offers no Show all, as the canvas draws it.
    const inSource = scope === undefined;
    // shortcut: Known values live here, until the Grammar feature stores them in main.
    const [known, setKnown] = useState<ReadonlyMap<string, boolean>>(new Map());

    return (
        <div className="min-h-0 flex-1 overflow-y-auto px-8 pt-4 pb-8">
            <GrammarList
                className="max-w-240"
                scope={scope}
                patterns={grammarPatterns.map(pattern => ({
                    ...pattern,
                    count: patternCount(pattern, share),
                    known: known.get(pattern.id) ?? pattern.known
                }))}
                onKnownChange={(id, value) => {
                    setKnown(current => new Map(current).set(id, value));
                }}
                showSource={!inSource}
                onShowAll={
                    inSource
                        ? undefined
                        : () => {
                              // shortcut: says where Show all leads, until Search shows a pattern's sentences (#203).
                              toasts.add({ title: t('grammar.showAll') });
                          }
                }
            />
        </div>
    );
}
