import {
    AddSourceFileInputSchema,
    CreateSourceInputSchema,
    SourceSchema,
    SourceTextSchema
} from '@michigo/core/schemas';
import { z } from 'zod';

import { base } from './base';

export const sources = {
    /** The Sources of a Project, oldest first. */
    list: base.input(SourceSchema.pick({ projectId: true })).output(z.array(SourceSchema)),
    /** A Source with its text and the place of each word. The page keeps it: nothing changes a saved text yet. */
    read: base.input(SourceSchema.pick({ id: true })).output(SourceTextSchema),
    /** Reads a pasted text, finds its words and saves it in a Project. */
    create: base.input(CreateSourceInputSchema).output(SourceSchema),
    /** Reads a file of the learner, finds its words and saves it in a Project. */
    addFile: base.input(AddSourceFileInputSchema).output(SourceSchema)
};
