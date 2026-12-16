import { describe, expect, it } from 'vitest';

import { projectSources, type FakeProjectSources } from '@/fake/sources';

import { addGroup, moveGroup, moveSource, removeItem, renameItem } from './sources-order';

const tree: FakeProjectSources = projectSources.hoshi ?? { groups: [], ungrouped: [] };
const ids = (value: FakeProjectSources) => ({
    groups: value.groups.map(group => [group.id, group.sources.map(source => source.id)]),
    ungrouped: value.ungrouped.map(source => source.id)
});

describe('sources order', () => {
    it('moves a Source into another group at an index', () => {
        expect(ids(moveSource(tree, 'op', 'season-1', 1))).toEqual({
            groups: [
                ['season-1', ['s1e01', 'op', 's1e02', 's1e03', 's1e04']],
                ['season-2', ['s2e01', 's2e02', 's2e03']]
            ],
            ungrouped: ['notes-1']
        });
    });

    it('moves a Source out to Ungrouped', () => {
        expect(ids(moveSource(tree, 's2e03', null, 0)).ungrouped).toEqual([
            's2e03',
            'notes-1',
            'op'
        ]);
    });

    it('reorders groups', () => {
        expect(ids(moveGroup(tree, 'season-2', 0)).groups.map(([id]) => id)).toEqual([
            'season-2',
            'season-1'
        ]);
    });

    it('moves the Sources of a deleted group to the end of Ungrouped', () => {
        const result = ids(removeItem(tree, 'group', 'season-2'));

        expect(result.groups.map(([id]) => id)).toEqual(['season-1']);
        expect(result.ungrouped).toEqual(['notes-1', 'op', 's2e01', 's2e02', 's2e03']);
    });

    it('deletes, renames and adds without touching the input', () => {
        const before = JSON.stringify(tree);

        expect(ids(removeItem(tree, 'source', 's1e02')).groups[0]?.[1]).not.toContain('s1e02');
        expect(renameItem(tree, 'source', 'op', 'OP').ungrouped[1]?.title).toBe('OP');
        expect(renameItem(tree, 'group', 'season-1', 'S1').groups[0]?.name).toBe('S1');
        expect(addGroup(tree, 'Movies').groups.at(-1)).toMatchObject({
            name: 'Movies',
            sources: []
        });
        expect(JSON.stringify(tree)).toBe(before);
    });

    it('moves a Source down inside its own group, where the removal shifts the index', () => {
        expect(ids(moveSource(tree, 's1e01', 'season-1', 1)).groups[0]?.[1]).toEqual([
            's1e02',
            's1e01',
            's1e03',
            's1e04'
        ]);
    });
});
