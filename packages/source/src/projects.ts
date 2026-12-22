import type { CreateProjectInput, Project } from '@michigo/core/schemas';

/** Keeps the learner's Projects. `@michigo/storage` implements it. */
export interface ProjectStore {
    /** Every Project, oldest first. */
    list(): Promise<Project[]>;
    /** Saves a new Project and returns it with the id and the creation time it got. */
    create(input: CreateProjectInput): Promise<Project>;
    /** Deletes a Project for good. One that is already gone counts as deleted. */
    delete(id: string): Promise<void>;
}
