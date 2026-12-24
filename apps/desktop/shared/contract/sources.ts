import { CreateSourceInputSchema, SourceSchema } from '@michigo/core/schemas';

import { base } from './base';

export const sources = {
    /** Reads a pasted text, finds its words and saves it in a Project. */
    create: base.input(CreateSourceInputSchema).output(SourceSchema)
};
