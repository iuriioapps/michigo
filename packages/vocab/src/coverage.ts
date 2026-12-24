import type {
    Coverage,
    CoverageOptions,
    ProjectCoverage,
    SourceCoverage
} from '@michigo/core/schemas';

/** Counts what the learner knows. `@michigo/storage` implements it. */
export interface CoverageStore {
    /** Fails with `project.notFound` when the Project is gone. */
    ofProject(id: string): Promise<ProjectCoverage>;
    /** Fails with `source.notFound` when the Source is gone. */
    ofSource(id: string): Promise<Coverage>;
    /** Fails with `source.groupGone` when the group is gone. */
    ofGroup(id: string): Promise<Coverage>;
    /** The Coverage of each Source of a Project, in no order. */
    inProject(projectId: string): Promise<SourceCoverage[]>;
    /** Changes how a Project counts, or its target. What is left out stays. */
    setOptions(options: CoverageOptions): Promise<void>;
}
