import {
    CreateProjectInputSchema,
    DeleteProjectInputSchema,
    ProjectSchema,
    RenameProjectInputSchema
} from '@michigo/core/schemas';
import { z } from 'zod';

import { base } from './base';

export const projects = {
    /** Every project, oldest first. */
    list: base.output(z.array(ProjectSchema)),
    /** Saves a project and returns it, with the id and timestamp main assigned. */
    create: base.input(CreateProjectInputSchema).output(ProjectSchema),
    rename: base.input(RenameProjectInputSchema).output(z.void()),
    /** Deletes a project for good. */
    delete: base.input(DeleteProjectInputSchema).output(z.void()),
    /** How many untouched words the delete of a project can take along. */
    untouchedWords: base.input(ProjectSchema.pick({ id: true })).output(z.int().nonnegative())
};
