import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/patterns/page-header';

export const Route = createFileRoute('/queue')({ component: QueuePage });

function QueuePage() {
    const { t } = useTranslation();

    return <PageHeader title={t('queue.title')} description={t('queue.description')} />;
}
