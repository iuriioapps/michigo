import { getRouteApi } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/ui/empty-state';

import { useProjectCoverage } from './project-coverage';

const route = getRouteApi('/projects/$projectId');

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

/**
 * What the Grammar tab of a stored Project shows.
 * shortcut: it lists nothing, until Grammar Patterns are detected.
 */
export function NothingToList() {
    const { t } = useTranslation();
    const { project } = useProjectCoverage(route.useLoaderData());

    if (project.sourceCount === undefined) {
        return null;
    }

    return project.sourceCount === 0 ? (
        <NoSources />
    ) : (
        <EmptyState
            heading={t('sources.later.heading')}
            headingLevel={2}
            description={t('sources.later.description')}
        />
    );
}
