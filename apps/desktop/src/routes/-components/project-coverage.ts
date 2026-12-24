import { useQuery } from '@tanstack/react-query';

import { type FakeProject, fakeProject, withCoverage } from '@/fake/projects';
import { orpc } from '@/lib/rpc';

/** The query for the Coverage of a Project. A sample Project of the screenshots brings its own. */
export const projectCoverage = (id: string) =>
    orpc.coverage.ofProject.queryOptions({
        input: { id },
        enabled: fakeProject(id) === undefined
    });

/** A Project with its counts, which follow the page. */
export function useProjectCoverage(project: FakeProject) {
    const query = useQuery(projectCoverage(project.id));

    return { project: withCoverage(project, query.data), query };
}
