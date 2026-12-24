import type {
    CreateProjectInput,
    DeleteProjectInput,
    Project,
    RenameProjectInput
} from '@michigo/core/schemas';

/** Keeps the learner's Projects. `@michigo/storage` implements it. */
export interface ProjectStore {
    /** Every Project, oldest first. */
    list(): Promise<Project[]>;
    /** Saves a new Project and returns it with the id and the creation time it got. */
    create(input: CreateProjectInput): Promise<Project>;
    /** Changes the name. A Project that is already gone stays gone, and that is no error. */
    rename(input: RenameProjectInput): Promise<void>;
    /**
     * Deletes a Project for good. One that is already gone counts as deleted. Its untouched words go
     * last, so one that the learner marks or meets in another Source before that stays.
     */
    delete(input: DeleteProjectInput): Promise<void>;
    /**
     * How many words occur in no other Project, are not Known and were never touched. They are the ones
     * that the delete can take along.
     */
    untouchedWords(id: string): Promise<number>;
}
