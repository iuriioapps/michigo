import { describe, expect, it } from 'vitest';

import type { SourcesTablePlace } from './sources-table';
import { moveFor } from './sources-table-drag';

const season1: SourcesTablePlace = { kind: 'group', id: 'g1', index: 0, size: 2 };
const ungrouped: SourcesTablePlace = { kind: 'ungrouped', index: 2, size: 1 };
const s1: SourcesTablePlace = { kind: 'source', id: 's1', group: 'g1', index: 0, size: 2 };
const s2: SourcesTablePlace = { kind: 'source', id: 's2', group: 'g1', index: 1, size: 2 };
const s4: SourcesTablePlace = { kind: 'source', id: 's4', group: null, index: 0, size: 1 };

describe('moveFor', () => {
    it.each([
        {
            name: 'a group onto the top of Ungrouped goes last',
            dragged: season1,
            target: ungrouped,
            edge: 'top',
            move: { kind: 'group', id: 'g1', index: 1 }
        },
        {
            name: "a Source onto its own group's row goes to its end",
            dragged: s1,
            target: season1,
            edge: null,
            move: { kind: 'source', id: 's1', group: 'g1', index: 1 }
        },
        {
            name: 'an edge that keeps the order changes nothing',
            dragged: s1,
            target: s2,
            edge: 'top',
            move: null
        },
        {
            name: 'a bottom edge in another group drops after that row',
            dragged: s4,
            target: s2,
            edge: 'bottom',
            move: { kind: 'source', id: 's4', group: 'g1', index: 2 }
        }
    ] as const)('$name', ({ dragged, target, edge, move }) => {
        expect(moveFor(dragged, target, edge)).toEqual(move);
    });
});
