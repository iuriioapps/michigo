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
 * What the Words and Grammar tabs of a stored Project show.
 * shortcut: they list nothing, until they read the words (#178) and Grammar Patterns are detected.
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
