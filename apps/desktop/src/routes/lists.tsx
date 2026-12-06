import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/patterns/page-header';

export const Route = createFileRoute('/lists')({ component: ListsPage });

function ListsPage() {
    const { t } = useTranslation();

    return <PageHeader title={t('lists.title')} description={t('lists.description')} />;
}
