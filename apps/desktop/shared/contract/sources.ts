import { CreateSourceInputSchema, SourceSchema } from '@michigo/core/schemas';
import { z } from 'zod';

import { base } from './base';

export const sources = {
    /** The Sources of a Project, oldest first. */
    list: base.input(SourceSchema.pick({ projectId: true })).output(z.array(SourceSchema)),
    /** Reads a pasted text, finds its words and saves it in a Project. */
    create: base.input(CreateSourceInputSchema).output(SourceSchema)
};
