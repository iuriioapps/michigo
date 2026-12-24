import {
    CreateProjectInputSchema,
    DeleteProjectInputSchema,
    ProjectSchema
} from '@michigo/core/schemas';
import { z } from 'zod';

import { base } from './base';

export const projects = {
    /** Every project, oldest first. */
    list: base.output(z.array(ProjectSchema)),
    /** Saves a project and returns it, with the id and timestamp main assigned. */
    create: base.input(CreateProjectInputSchema).output(ProjectSchema),
    /** Deletes a project for good. */
    delete: base.input(DeleteProjectInputSchema).output(z.void())
};
