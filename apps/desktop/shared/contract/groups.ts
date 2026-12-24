import {
    CreateGroupInputSchema,
    MoveGroupInputSchema,
    SourceGroupSchema
} from '@michigo/core/schemas';
import { z } from 'zod';

import { base } from './base';

export const groups = {
    /** The groups of a Project, in the order of the learner. */
    list: base
        .input(CreateGroupInputSchema.pick({ projectId: true }))
        .output(z.array(SourceGroupSchema)),
    create: base.input(CreateGroupInputSchema).output(SourceGroupSchema),
    rename: base
        .input(
            SourceGroupSchema.pick({ id: true }).extend({ name: CreateGroupInputSchema.shape.name })
        )
        .output(z.void()),
    setCollapsed: base
        .input(SourceGroupSchema.pick({ id: true, collapsed: true }))
        .output(z.void()),
    move: base.input(MoveGroupInputSchema).output(z.void()),
    /** Deletes a group. Its Sources become Ungrouped. */
    delete: base.input(SourceGroupSchema.pick({ id: true })).output(z.void())
};
