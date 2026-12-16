import type { FakeGroup, FakeProjectSources, FakeSource } from '@/fake/sources';

// shortcut: the order lives in component state, until the Source feature stores it in main.

function without(tree: FakeProjectSources, sourceId: string): [FakeProjectSources, FakeSource] {
    let moved: FakeSource | undefined;
    const take = (sources: FakeSource[]) =>
        sources.filter(source => {
            if (source.id === sourceId) {
                moved = source;
            }

            return source.id !== sourceId;
        });
    const rest = {
        groups: tree.groups.map(group => ({ ...group, sources: take(group.sources) })),
        ungrouped: take(tree.ungrouped)
    };

    if (moved === undefined) {
        throw new Error(`No Source ${sourceId}`);
    }

    return [rest, moved];
}

const insert = <T>(items: T[], index: number, item: T) => [
    ...items.slice(0, index),
    item,
    ...items.slice(index)
];

/** Moves a Source to `index` among the Sources of a group, or of Ungrouped for `null`. */
export function moveSource(
    tree: FakeProjectSources,
    sourceId: string,
    groupId: string | null,
    index: number
): FakeProjectSources {
    const [rest, source] = without(tree, sourceId);

    return groupId === null
        ? { ...rest, ungrouped: insert(rest.ungrouped, index, source) }
        : {
              ...rest,
              groups: rest.groups.map(group =>
                  group.id === groupId
                      ? { ...group, sources: insert(group.sources, index, source) }
                      : group
              )
          };
}

/** Moves a group to `index` among the groups. */
export function moveGroup(
    tree: FakeProjectSources,
    groupId: string,
    index: number
): FakeProjectSources {
    const group = tree.groups.find(candidate => candidate.id === groupId);

    if (group === undefined) {
        return tree;
    }

    return {
        ...tree,
        groups: insert(
            tree.groups.filter(candidate => candidate !== group),
            index,
            group
        )
    };
}

/** Deletes a Source, or a group whose Sources move to the end of Ungrouped. */
export function removeItem(
    tree: FakeProjectSources,
    kind: 'group' | 'source',
    id: string
): FakeProjectSources {
    if (kind === 'source') {
        return without(tree, id)[0];
    }
    const group = tree.groups.find(candidate => candidate.id === id);

    return {
        groups: tree.groups.filter(candidate => candidate.id !== id),
        ungrouped: [...tree.ungrouped, ...(group?.sources ?? [])]
    };
}

/** Renames a Source or a group. */
export function renameItem(
    tree: FakeProjectSources,
    kind: 'group' | 'source',
    id: string,
    name: string
): FakeProjectSources {
    const rename = (source: FakeSource) => (source.id === id ? { ...source, title: name } : source);

    return kind === 'group'
        ? {
              ...tree,
              groups: tree.groups.map(group => (group.id === id ? { ...group, name } : group))
          }
        : {
              groups: tree.groups.map(group => ({ ...group, sources: group.sources.map(rename) })),
              ungrouped: tree.ungrouped.map(rename)
          };
}

/** Adds an empty group after the others. */
export function addGroup(tree: FakeProjectSources, name: string): FakeProjectSources {
    const group: FakeGroup = {
        id: `group-${String(Date.now())}`,
        name,
        collapsed: false,
        words: 0,
        unknown: 0,
        coverage: 0,
        gapWords: 0,
        sources: []
    };

    return { ...tree, groups: [...tree.groups, group] };
}
