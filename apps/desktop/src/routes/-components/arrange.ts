import type { MoveGroupInput, MoveSourceInput, Source } from '@michigo/core/schemas';

/** The Sources of a Project after one of them moved. Each group keeps the order of the others. */
export function placeSource(
    sources: readonly Source[],
    { id, groupId, index }: MoveSourceInput
): Source[] {
    const others = sources.filter(source => source.id !== id);
    const next = others.filter(source => (source.groupId ?? null) === groupId)[index];

    return others.toSpliced(
        next === undefined ? others.length : others.indexOf(next),
        0,
        ...sources
            .filter(source => source.id === id)
            .map(source => ({ ...source, groupId: groupId ?? undefined }))
    );
}

/** The groups of a Project after one of them moved. */
export function placeGroup<Group extends { id: string }>(
    groups: readonly Group[],
    { id, index }: MoveGroupInput
): Group[] {
    return groups
        .filter(group => group.id !== id)
        .toSpliced(index, 0, ...groups.filter(group => group.id === id));
}
