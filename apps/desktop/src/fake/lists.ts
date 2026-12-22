// shortcut: fixture data, until the Word List feature reads lists and members from main.

import { projects } from './projects';
import { words } from './words';

export type ListKind = 'names' | 'stopwords' | 'custom';

export interface FakeList {
    id: string;
    kind: ListKind;
    /** A custom list's name; Names and Stopwords take theirs from the catalog. */
    name?: string;
    /** The Project that owns the list, or undefined for a global list. */
    projectId?: string;
    /** Word ids from the word fixtures. */
    wordIds: string[];
}

// A custom list holds the words whose Word detail names it, so both views agree.
const custom = (id: string, name: string, projectId?: string): FakeList => ({
    id,
    kind: 'custom',
    name,
    projectId,
    wordIds: words.filter(word => word.wordLists.includes(name)).map(word => word.id)
});
const nameIds = words.filter(word => word.name === true).map(word => word.id);
const unrecognizedIds = words.filter(word => word.kind === 'unrecognized').map(word => word.id);

export const wordLists: FakeList[] = [
    { id: 'global-names', kind: 'names', wordIds: nameIds.slice(0, 1) },
    { id: 'global-stopwords', kind: 'stopwords', wordIds: unrecognizedIds.slice(0, 2) },
    custom('cooking', 'Cooking'),
    custom('keigo', '敬語'),
    ...projects.flatMap(project => [
        {
            id: `${project.id}-names`,
            kind: 'names' as const,
            projectId: project.id,
            wordIds: project.id === 'hoshi' ? nameIds : []
        },
        {
            id: `${project.id}-stopwords`,
            kind: 'stopwords' as const,
            projectId: project.id,
            wordIds: project.id === 'hoshi' ? unrecognizedIds : []
        }
    ]),
    custom('magic', 'Magic words', 'hoshi'),
    custom('journey', '旅の言葉', 'hoshi')
];

export function fakeList(id: string): FakeList | undefined {
    return wordLists.find(list => list.id === id);
}

/** The lists that a Project owns. One that main made has its built-in lists, still empty. */
export function listsOf(projectId: string): FakeList[] {
    const own = wordLists.filter(list => list.projectId === projectId);

    return own.length > 0
        ? own
        : (['names', 'stopwords'] as const).map(kind => ({
              id: `${projectId}-${kind}`,
              kind,
              projectId,
              wordIds: []
          }));
}
