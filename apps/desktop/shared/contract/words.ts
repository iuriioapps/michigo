import {
    SetKnownInputSchema,
    SourceSchema,
    WordPageSchema,
    WordQuerySchema,
    WordSchema
} from '@michigo/core/schemas';
import { z } from 'zod';

import { base } from './base';

export const words = {
    get: base.input(WordSchema.pick({ id: true })).output(WordSchema),
    list: base.input(WordQuerySchema).output(WordPageSchema),
    /** The ids of the Known words of a Source. */
    knownIn: base
        .input(z.object({ sourceId: SourceSchema.shape.id }))
        .output(z.array(WordSchema.shape.id)),
    /** Marks words Known or not Known, in every Source. */
    setKnown: base.input(SetKnownInputSchema).output(z.void())
};
