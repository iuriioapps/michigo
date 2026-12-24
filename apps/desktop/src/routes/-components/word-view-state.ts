import type { WordQuery, WordScope } from '@michigo/core/schemas';
import { createStore, useStore } from '@tanstack/react-store';

/** The properties that a stored word can be filtered by. */
export type WordFilterProperty = 'partOfSpeech' | 'kind';

export interface WordFilter {
    readonly property: WordFilterProperty;
    /** None while the learner has not chosen one yet. */
    readonly values: readonly string[];
}

/** What the learner chose in one word view. */
export interface WordViewState {
    /** A group or a Source of a Project. Without one, the view shows its whole Project or Source. */
    readonly scope?: WordScope;
    readonly known: WordQuery['known'];
    readonly sort: WordQuery['sort'];
    readonly search: string;
    /** In the order in which the learner added them. */
    readonly filters: readonly WordFilter[];
}

const defaults: WordViewState = {
    known: 'unknown',
    sort: { by: 'occurrences', desc: true },
    search: '',
    filters: []
};

// One state for each Project and each Source, by its id. It lasts until the app quits.
const views = createStore<ReadonlyMap<string, WordViewState>>(new Map());

export function changeWordView(id: string, change: Partial<WordViewState>): void {
    views.setState(all => new Map(all).set(id, { ...(all.get(id) ?? defaults), ...change }));
}

export const useWordViewState = (id: string): WordViewState =>
    useStore(views, all => all.get(id) ?? defaults);
