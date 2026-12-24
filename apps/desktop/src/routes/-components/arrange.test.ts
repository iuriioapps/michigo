import type { Source } from '@michigo/core/schemas';
import { describe, expect, it } from 'vitest';

import { placeGroup, placeSource } from './arrange';

const source = (id: string, groupId?: string): Source => ({
    id,
    groupId,
    projectId: 'p',
    title: id,
    format: 'text',
    createdAt: 0
});

/** 朝 and 昼 in the group 春, and 夜 and 雪 Ungrouped. */
const sources = [source('夜'), source('朝', '春'), source('雪'), source('昼', '春')];

const order = (list: readonly Source[]) =>
    ['春', '夏', undefined].map(group =>
        list
            .filter(({ groupId }) => groupId === group)
            .map(({ id }) => id)
            .join('')
    );

describe('placeSource', () => {
    it.each([
        ['down in its group', { id: '朝', groupId: '春', index: 1 }, ['昼朝', '', '夜雪']],
        ['up in its group', { id: '昼', groupId: '春', index: 0 }, ['昼朝', '', '夜雪']],
        ['into another group', { id: '雪', groupId: '春', index: 1 }, ['朝雪昼', '', '夜']],
        ['into an empty group', { id: '朝', groupId: '夏', index: 0 }, ['昼', '朝', '夜雪']],
        ['to the end of Ungrouped', { id: '朝', groupId: null, index: 9 }, ['昼', '', '夜雪朝']],
        ['nowhere when it is gone', { id: '空', groupId: null, index: 0 }, ['朝昼', '', '夜雪']]
    ])('moves a Source %s', (_, move, expected) => {
        expect(order(placeSource(sources, move))).toEqual(expected);
    });
});

describe('placeGroup', () => {
    it('moves a group among the others', () => {
        const groups = [{ id: '春' }, { id: '夏' }, { id: '秋' }];

        expect(placeGroup(groups, { id: '春', index: 2 }).map(({ id }) => id)).toEqual([
            '夏',
            '秋',
            '春'
        ]);
    });
});
