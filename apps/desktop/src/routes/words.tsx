import { createFileRoute } from '@tanstack/react-router';
import { Download, Plus, RefreshCw, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AddWordDialog } from '@/components/features/add-word-dialog';
import { AnkiUpdateDialog } from '@/components/features/anki-update-dialog';
import { PageHeader } from '@/components/patterns/page-header';
import { Button } from '@/components/ui/button';
import { useToastManager } from '@/components/ui/toast';
import { WordView } from '@/components/features/word-view';
import { projects } from '@/fake/projects';
import { sourcesOf } from '@/fake/sources';
import { wordsIn } from '@/fake/words';

import { CsvImportDialog } from './-components/csv-import-dialog';

export const Route = createFileRoute('/words')({ component: WordBankPage });

// Every word of every Project, with the number of Sources that hold it.
const ids = projects.flatMap(project => sourcesOf(project.id).map(source => source.id));
const rows = wordsIn(ids, ids);

function WordBankPage() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [addOpen, setAddOpen] = useState(false);
    const [dialog, setDialog] = useState<'anki' | 'csv'>();
    const known = rows.filter(row => row.known).length;

    return (
        <div className="flex h-full flex-col">
            <PageHeader
                title={t('wordBank.title')}
                description={t('wordBank.summary', { count: rows.length, known })}
                actions={
                    <>
                        <Button
                            variant="primary"
                            onClick={() => {
                                setAddOpen(true);
                            }}
                        >
                            <Plus />
                            {t('wordBank.addWord')}
                        </Button>
                        <Button
                            onClick={() => {
                                setDialog('anki');
                            }}
                        >
                            <RefreshCw />
                            {t('wordBank.updateFromAnki')}
                        </Button>
                        <Button
                            onClick={() => {
                                setDialog('csv');
                            }}
                        >
                            <Upload />
                            {t('wordBank.importCsv')}
                        </Button>
                        <Button
                            onClick={() => {
                                toasts.add({
                                    title: t('wordView.exported', { count: rows.length })
                                });
                            }}
                        >
                            <Download />
                            {t('wordBank.export')}
                        </Button>
                    </>
                }
            />
            <div className="flex min-h-0 flex-1 flex-col px-8 pb-8">
                <WordView
                    // The header has Export CSV, so the bar leaves it out.
                    exportable={false}
                    view="wordBank"
                    rows={rows}
                    defaultKnown="all"
                    defaultSort={{ id: 'sources', desc: true }}
                    properties={['partOfSpeech', 'wordList', 'names', 'kind', 'jlpt', 'frequency']}
                    actions={[
                        'markKnown',
                        'markUnknown',
                        'addToWordList',
                        'addToCardQueue',
                        'delete'
                    ]}
                    onAddWord={() => {
                        setAddOpen(true);
                    }}
                />
            </div>
            <AnkiUpdateDialog
                open={dialog === 'anki'}
                onClose={() => {
                    setDialog(undefined);
                }}
            />
            <CsvImportDialog
                open={dialog === 'csv'}
                onClose={() => {
                    setDialog(undefined);
                }}
            />
            <AddWordDialog
                open={addOpen}
                onClose={() => {
                    setAddOpen(false);
                }}
                // shortcut: the words are not added, until the Add word feature writes them to main.
                onAdd={texts => {
                    toasts.add({
                        title: t('addWord.added', { count: texts.length }),
                        type: 'success'
                    });
                }}
            />
        </div>
    );
}
