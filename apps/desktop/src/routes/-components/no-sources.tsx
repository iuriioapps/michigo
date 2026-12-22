import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/ui/empty-state';

/** What a tab of a Project shows before its first Source. */
export function NoSources() {
    const { t } = useTranslation();

    return (
        <EmptyState
            heading={t('sources.empty.heading')}
            headingLevel={3}
            description={t('sources.empty.description')}
        />
    );
}
