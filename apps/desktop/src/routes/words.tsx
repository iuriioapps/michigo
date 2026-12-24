import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Download, Plus, RefreshCw, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AddWordDialog } from '@/components/features/add-word-dialog';
import { AnkiUpdateDialog } from '@/components/features/anki-update-dialog';
import { PageHeader } from '@/components/patterns/page-header';
import { Button } from '@/components/ui/button';
import { useToastManager } from '@/components/ui/toast';
import { orpc } from '@/lib/rpc';

import { CsvImportDialog } from './-components/csv-import-dialog';
import { StoredWords } from './-components/stored-words';
import { useWordExport } from './-components/use-word-export';
import { filterInput } from './-components/use-word-filters';
import { WORD_BANK, useWordViewState } from './-components/word-view-state';

export const Route = createFileRoute('/words')({ component: WordBankPage });

function WordBankPage() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [addOpen, setAddOpen] = useState(false);
    const [dialog, setDialog] = useState<'anki' | 'csv'>();
    const size = useQuery(orpc.words.count.queryOptions()).data;
    const view = useWordViewState(WORD_BANK);
    const { isExporting, exportWords } = useWordExport();

    return (
        <div className="flex h-full flex-col">
            <PageHeader
                title={t('wordBank.title')}
                description={
                    size && t('wordBank.summary', { count: size.words, known: size.known })
                }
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
                            aria-disabled={isExporting || undefined}
                            aria-busy={isExporting || undefined}
                            onClick={() => {
                                if (!isExporting) {
                                    exportWords({
                                        scope: { kind: 'wordBank' },
                                        known: view.known,
                                        sort: view.sort,
                                        ...filterInput(view),
                                        name: t('wordBank.title')
                                    });
                                }
                            }}
                        >
                            <Download />
                            {t('wordBank.export')}
                        </Button>
                    </>
                }
            />
            <div className="flex min-h-0 flex-1 flex-col px-8 pb-8">
                <StoredWords
                    name={t('wordBank.title')}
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
