/** Copies all data that the learner can lose. `@michigo/storage` implements it. */
export interface SnapshotStore {
    /** Makes a copy, named after its time and the action that follows. */
    create(reason: 'import'): Promise<void>;
}
