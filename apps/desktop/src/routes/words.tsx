import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/patterns/page-header';

export const Route = createFileRoute('/words')({ component: WordsPage });

function WordsPage() {
    const { t } = useTranslation();

    return <PageHeader title={t('wordBank.title')} description={t('wordBank.description')} />;
}
